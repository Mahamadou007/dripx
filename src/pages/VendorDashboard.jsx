import React, { useEffect, useState, useCallback } from 'react';
import {
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  Loader2,
  CheckCircle,
  MessageCircle,
  MapPin,
  Clock,
  AlertCircle,
  Eye,
  EyeOff,
  Trash2,
  Archive,
  RotateCcw
} from 'lucide-react';
import {
  supabase,
  formatXOF,
  buildWhatsAppLink,
  getVendorByOwner,
  getProducts,
  getVendorOrders,
  subscribeToOrders,
  subscribeToVendors,
  subscribeToProducts
} from '../supabase';
import { useAuth } from '../auth';
import AddProductModal from '../AddProductModal';
import { useToast } from '../ToastContext';

export default function VendorDashboard() {
  const { user, profile, locale } = useAuth();
  const { success: showSuccessToast } = useToast();
  const isFr = locale === 'fr';

  const [vendorData, setVendorData] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [orderFilterTab, setOrderFilterTab] = useState('active'); // 'active' | 'archived'
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [notice, setNotice] = useState('');

  const loadVendorInfo = useCallback(async (showLoading = true) => {
    if (!user) return;
    if (showLoading) setLoading(true);

    try {
      // 1. Fetch Vendor Record by owner_id (auth.uid())
      const { data: vData } = await getVendorByOwner(user.id);
      let currentVendor = vData;

      if (!currentVendor) {
        currentVendor = {
          id: null,
          owner_id: user.id,
          store_name: profile?.full_name ? `${profile.full_name.toUpperCase()} ATELIER` : 'MON ATELIER',
          phone: profile?.phone || '',
          whatsapp_number: profile?.phone || '',
          city: 'Bamako',
          address: 'Bamako, Mali',
          approval_status: profile?.role === 'admin' ? 'approved' : 'pending'
        };
      }
      setVendorData(currentVendor);

      // 2. Fetch Products for this specific vendor_id
      if (currentVendor?.id) {
        const prodRes = await getProducts({ vendorId: currentVendor.id, includeUnapproved: true });
        const prods = Array.isArray(prodRes) ? prodRes : prodRes?.data || [];
        setProducts(prods);

        // 3. Fetch Orders for this specific vendor_id
        const orderRes = await getVendorOrders(currentVendor.id);
        setOrders(orderRes?.data || orderRes || []);
      } else {
        setProducts([]);
        setOrders([]);
      }
    } catch (e) {
      console.warn('Dashboard load warning:', e);
      setProducts([]);
      setOrders([]);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [user, profile]);

  useEffect(() => {
    loadVendorInfo(true);

    // Subscribe to real-time order updates for vendor
    const unsubscribeOrders = subscribeToOrders((orderPayload) => {
      // Refresh vendor orders immediately
      loadVendorInfo(false);
    });

    // Subscribe to real-time vendor updates (e.g. admin approval)
    const unsubscribeVendors = subscribeToVendors((vendorPayload) => {
      if (vendorPayload && (!vendorData?.id || vendorPayload.id === vendorData?.id || vendorPayload.owner_id === user?.id)) {
        setVendorData((prev) => ({ ...prev, ...vendorPayload }));
        loadVendorInfo(false);
      }
    });

    // Subscribe to real-time product updates for vendor
    const unsubscribeProducts = subscribeToProducts(() => {
      loadVendorInfo(false);
    });

    return () => {
      unsubscribeOrders();
      unsubscribeVendors();
      unsubscribeProducts();
    };
  }, [loadVendorInfo, user?.id]);

  const handleDeleteProduct = async (productId) => {
    if (!confirm(isFr ? "Voulez-vous vraiment supprimer cet article ?" : "Are you sure you want to delete this piece?")) return;

    if (supabase) {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', productId);

      if (error) {
        alert((isFr ? "Erreur lors de la suppression : " : "Error during deletion: ") + error.message);
        return;
      }
    }

    // Remove product from state immediately
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    showSuccessToast(isFr ? "Article supprimé avec succès." : "Piece deleted successfully.");
  };

  const handleStockChange = async (productId, newStock) => {
    setProducts((prev) =>
      (prev || []).map((p) => (p.id === productId ? { ...p, stock_status: newStock } : p))
    );

    if (supabase) {
      try {
        const { error } = await supabase
          .from('products')
          .update({ stock_status: newStock })
          .eq('id', productId);

        if (error) {
          console.error('Supabase Query Error (handleStockChange):', error);
        }
      } catch (err) {
        console.error('Supabase Query Error (handleStockChange catch):', err);
      }
    }
  };

  const handleOrderStatusChange = async (orderId, newStatus) => {
    setOrders((prev) =>
      (prev || []).map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
    );

    if (supabase) {
      try {
        const { error } = await supabase
          .from('orders')
          .update({ status: newStatus })
          .eq('id', orderId);

        if (error) {
          console.error('Supabase Query Error (handleOrderStatusChange):', error);
        }
      } catch (err) {
        console.error('Supabase Query Error (handleOrderStatusChange catch):', err);
      }
    }
  };

  const handleArchiveOrder = async (orderId) => {
    if (supabase) {
      try {
        const { error } = await supabase
          .from('orders')
          .update({ is_archived: true })
          .eq('id', orderId);
        if (error) {
          console.error("Archive order error:", error);
          alert((isFr ? "Erreur lors de l'archivage : " : "Error archiving order: ") + error.message);
          return;
        }
      } catch (err) {
        console.error("Archive error catch:", err);
      }
    }
    setOrders((prev) => (prev || []).map((o) => (o.id === orderId ? { ...o, is_archived: true } : o)));
    showSuccessToast(isFr ? 'Commande archivée avec succès !' : 'Order archived successfully!');
  };

  const handleUnarchiveOrder = async (orderId) => {
    if (supabase) {
      try {
        const { error } = await supabase
          .from('orders')
          .update({ is_archived: false })
          .eq('id', orderId);
        if (error) {
          console.error("Unarchive order error:", error);
          alert((isFr ? "Erreur lors du désarchivage : " : "Error unarchiving order: ") + error.message);
          return;
        }
      } catch (err) {
        console.error("Unarchive error catch:", err);
      }
    }
    setOrders((prev) => (prev || []).map((o) => (o.id === orderId ? { ...o, is_archived: false } : o)));
    showSuccessToast(isFr ? 'Commande restaurée avec succès !' : 'Order restored successfully!');
  };

  const activeOrders = (orders || []).filter((o) => !o.is_archived);
  const archivedOrders = (orders || []).filter((o) => Boolean(o.is_archived));
  const displayedOrders = orderFilterTab === 'active' ? activeOrders : archivedOrders;

  const potentialRevenue = (activeOrders || []).reduce((sum, o) => {
    const itemTotal = o.total_xof || (o.items || []).reduce((s, it) => s + (it.unit_price_xof || 0) * (it.quantity || 1), 0) || 0;
    return sum + (itemTotal || o.total || 0);
  }, 0);

  if (loading) {
    return (
      <main className="route-status">
        <p className="eyebrow">DRIPX+ · ESPACE VENDEUR</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Loader2 className="spin" size={24} />
          <h1>{isFr ? 'Chargement de votre atelier…' : 'Loading your workshop…'}</h1>
        </div>
      </main>
    );
  }

  const isApproved = vendorData?.approval_status === 'approved';
  const isPending = !isApproved;

  const currentStoreName = vendorData?.store_name || vendorData?.business_name || 'MON ATELIER';

  return (
    <main className="portal">
      <aside id="profile" className="portal-side">
        <p className="eyebrow">DRIPX+ · {isFr ? 'VENDEUR MALI' : 'MALI VENDOR'}</p>
        <h2>
          {(currentStoreName || '').split(' ').slice(0, 2).join(' ')}
          <br />
          <em>{(currentStoreName || '').split(' ').slice(2).join(' ') || (vendorData?.city || 'MALI').toUpperCase()}</em>
        </h2>

        <nav>
          <a className="active">{isFr ? 'Vue d’ensemble' : 'Overview'}</a>
          <a href="#inventory">{isFr ? 'Mes créations' : 'My Pieces'}</a>
          <a href="#orders">
            {isFr ? 'Commandes' : 'Orders'} <b>{(orders || []).length}</b>
          </a>
        </nav>

        <p className="portal-note">
          {isFr ? 'Statut boutique' : 'Store status'}:<br />
          <span style={{ color: isApproved ? '#52c575' : '#f59e0b', fontWeight: 700 }}>
            ● {isApproved ? (isFr ? 'Approuvée' : 'Approved') : (isFr ? 'En attente de validation' : 'Pending review')}
          </span>
          <br />
          <small style={{ color: '#888' }}>
            <MapPin size={11} style={{ display: 'inline', marginRight: '3px' }} />
            {vendorData?.city ? `${vendorData.city} · ` : ''}{vendorData?.address || 'Partout au Mali'}
          </small>
        </p>
      </aside>

      <section className="portal-content">
        {/* EXPLICIT PENDING STATUS BANNER */}
        {isPending && (
          <div className="pending-status-banner">
            <div className="pending-banner-icon">
              <Clock size={22} />
            </div>
            <div className="pending-banner-content">
              <h3>
                {isFr
                  ? "Votre demande de compte vendeur est en cours de validation par l'administration DripX+"
                  : "Your vendor account application is pending review by DripX+ administration"}
              </h3>
              <p>
                {isFr
                  ? "Votre boutique et vos confections resteront privées jusqu'à l'approbation administrative de votre atelier. Dès validation par l'équipe DripX+, vos pièces seront immédiatement publiées sur le catalogue public."
                  : "Your store and pieces will remain unlisted until administrative approval. Once validated by DripX+, your pieces will be published live."}
              </p>
            </div>
          </div>
        )}

        <div className="portal-head">
          <div>
            <p className="eyebrow">
              {isFr ? 'BON RETOUR' : 'WELCOME BACK'}, {profile?.full_name?.toUpperCase() || user?.email?.split('@')[0]?.toUpperCase()}
            </p>
            <h1>
              {isFr ? 'Votre atelier' : 'Your workshop'}
              <br />
              <em>{isFr ? 'avance.' : 'in action.'}</em>
            </h1>
          </div>

          <button
            className="primary"
            onClick={() => setShowAddModal(true)}
          >
            <Plus size={17} />
            {isFr ? 'Ajouter une pièce' : 'Add new piece'}
          </button>
        </div>

        {notice && (
          <div className="review-notice">
            <CheckCircle size={16} />
            <span>{notice}</span>
          </div>
        )}

        <div className="metric-grid">
          <div className="metric">
            <Package />
            <b>{String((products || []).length).padStart(2, '0')}</b>
            <span>{isFr ? 'Articles au catalogue' : 'Catalog pieces'}</span>
          </div>

          <div className="metric">
            <ShoppingBag />
            <b>{String((orders || []).filter((o) => o.status === 'new').length).padStart(2, '0')}</b>
            <span>{isFr ? 'Nouvelles demandes' : 'New order requests'}</span>
          </div>

          <div className="metric">
            <TrendingUp />
            <b>{formatXOF(potentialRevenue)}</b>
            <span>{isFr ? 'Demandes potentielles' : 'Potential revenue'}</span>
          </div>
        </div>

        {/* Inventory Section */}
        <section id="inventory" className="portal-block">
          <div className="block-head">
            <div>
              <p className="eyebrow">{isFr ? 'INVENTAIRE' : 'INVENTORY'}</p>
              <h2>{isFr ? 'Vos créations en catalogue' : 'Your catalogue pieces'}</h2>
            </div>
            <button className="text-link" onClick={() => setShowAddModal(true)}>
              <Plus size={14} /> {isFr ? 'Ajouter' : 'Add piece'}
            </button>
          </div>

          {(products || []).length > 0 ? (
            <div className="inventory">
              {(products || []).map((p) => {
                const pTitle = isFr ? (p.title_fr || p.title) : (p.title_en || p.title_fr || p.title);
                const pPrice = p.price_xof || p.price;
                const pImg = p.image_url || p.image || p.cover_url || 'https://via.placeholder.com/300';
                const pSizes = p.sizes ? (Array.isArray(p.sizes) ? p.sizes.join(', ') : p.sizes) : 'M, L, XL';
                const isItemPublished = p.is_published && isApproved;

                return (
                  <div className="inventory-row" key={p.id}>
                    <img
                      src={pImg}
                      alt={pTitle}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = 'https://via.placeholder.com/300';
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <b>{pTitle}</b>
                        <span
                          className={`visibility-badge ${isItemPublished ? 'published' : 'unlisted'}`}
                          title={isItemPublished ? (isFr ? 'Visible en ligne' : 'Live') : (isFr ? 'Non listé (en attente)' : 'Unlisted (pending)')}
                        >
                          {isItemPublished ? (
                            <>
                              <Eye size={11} /> {isFr ? 'En ligne' : 'Live'}
                            </>
                          ) : (
                            <>
                              <EyeOff size={11} /> {isFr ? 'En attente' : 'Pending'}
                            </>
                          )}
                        </span>
                      </div>
                      <small>
                        {formatXOF(pPrice)} · {pSizes}
                      </small>
                    </div>
                    <select
                      value={p.stock_status || 'in_stock'}
                      onChange={(e) => handleStockChange(p.id, e.target.value)}
                    >
                      <option value="in_stock">{isFr ? 'En stock' : 'In stock'}</option>
                      <option value="on_order">{isFr ? 'Sur commande' : 'Made to order'}</option>
                      <option value="out_of_stock">{isFr ? 'Rupture de stock' : 'Out of stock'}</option>
                    </select>

                    <button
                      type="button"
                      className="delete-product-btn"
                      onClick={() => handleDeleteProduct(p.id)}
                      title={isFr ? "Supprimer cet article" : "Delete this piece"}
                      style={{
                        background: 'none',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        borderRadius: '6px',
                        padding: '6px 8px',
                        color: '#ef4444',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        marginLeft: '8px'
                      }}
                    >
                      <Trash2 size={13} />
                      <span>{isFr ? 'Supprimer' : 'Delete'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-catalog" style={{ padding: '35px 15px' }}>
              <Package size={38} />
              <h3>{isFr ? 'Aucun article publié' : 'No pieces published'}</h3>
              <p>
                {isFr
                  ? 'Votre inventaire est vide. Cliquez sur le bouton ci-dessous pour publier votre premier article.'
                  : 'Your inventory is empty. Click the button below to publish your first piece.'}
              </p>
              <button className="primary" onClick={() => setShowAddModal(true)}>
                <Plus size={16} />
                {isFr ? 'Ajouter une pièce' : 'Add piece'}
              </button>
            </div>
          )}
        </section>

        {/* Orders Section */}
        <section id="orders" className="portal-block">
          <div className="block-head" style={{ marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <p className="eyebrow">{isFr ? 'COMMANDES REÇUES' : 'INCOMING REQUESTS'}</p>
              <h2>{isFr ? 'Demandes des acheteurs' : 'Buyer order requests'}</h2>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`role-tab-btn ${orderFilterTab === 'active' ? 'is-active' : ''}`}
                onClick={() => setOrderFilterTab('active')}
                style={{
                  padding: '7px 14px',
                  fontSize: '12px',
                  fontWeight: 700,
                  borderRadius: '8px',
                  cursor: 'pointer',
                  border: orderFilterTab === 'active' ? '1px solid var(--red)' : '1px solid var(--line)',
                  background: orderFilterTab === 'active' ? '#fff' : 'transparent',
                  color: orderFilterTab === 'active' ? 'var(--red)' : 'var(--text)'
                }}
              >
                <Package size={13} style={{ display: 'inline', marginRight: '4px' }} />
                {isFr ? `Commandes actives (${activeOrders.length})` : `Active Orders (${activeOrders.length})`}
              </button>
              <button
                type="button"
                className={`role-tab-btn ${orderFilterTab === 'archived' ? 'is-active' : ''}`}
                onClick={() => setOrderFilterTab('archived')}
                style={{
                  padding: '7px 14px',
                  fontSize: '12px',
                  fontWeight: 700,
                  borderRadius: '8px',
                  cursor: 'pointer',
                  border: orderFilterTab === 'archived' ? '1px solid var(--red)' : '1px solid var(--line)',
                  background: orderFilterTab === 'archived' ? '#fff' : 'transparent',
                  color: orderFilterTab === 'archived' ? 'var(--red)' : 'var(--text)'
                }}
              >
                <Archive size={13} style={{ display: 'inline', marginRight: '4px' }} />
                {isFr ? `Commandes archivées (${archivedOrders.length})` : `Archived Orders (${archivedOrders.length})`}
              </button>
            </div>
          </div>

          {(displayedOrders || []).length > 0 ? (
            <div className="order-list">
              {(displayedOrders || []).map((o) => {
                const firstItem = o.items?.[0];
                const itemTitle = firstItem?.product_title_snapshot || firstItem?.product_title || o.product || 'Pièce';
                const itemSize = firstItem?.size || o.size || 'M';
                const itemPrice = o.total_xof || firstItem?.unit_price_xof || o.total || 0;
                const buyerDisplayName = o.buyer?.full_name || o.buyer_name || o.buyer || 'Client DripX+';
                const buyerPhone = o.buyer?.phone || o.buyer_phone || o.phone || '';

                const waReplyMsg = isFr
                  ? `Bonjour ${buyerDisplayName}, j'ai bien reçu votre demande sur DripX+ pour "${itemTitle}" (Taille ${itemSize}). Convenons de la livraison ou remise en main propre.`
                  : `Hello ${buyerDisplayName}, I received your DripX+ order request for "${itemTitle}" (Size ${itemSize}). Let's arrange delivery or pickup.`;

                const buyerWaUrl = buildWhatsAppLink(buyerPhone, waReplyMsg);

                return (
                  <div className="order-card-detailed" key={o.id}>
                    <div className="order-card-header">
                      <b>{o.order_number || o.id}</b>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                        {o.payment_status === 'paid' && (
                          <span className="payment-badge payment-paid">
                            {isFr ? 'Payé · SasPay' : 'Paid · SasPay'}
                          </span>
                        )}
                        <span className={`status-badge status-${o.status || 'new'}`}>
                          {o.status === 'new'
                            ? isFr ? 'Nouveau' : 'New'
                            : o.status === 'confirmed'
                            ? isFr ? 'Confirmé' : 'Confirmed'
                            : o.status === 'preparing'
                            ? isFr ? 'En préparation' : 'Preparing'
                            : o.status === 'ready'
                            ? isFr ? 'Prêt pour retrait' : 'Ready'
                            : o.status === 'completed'
                            ? isFr ? 'Terminé' : 'Completed'
                            : o.status}
                        </span>
                      </div>
                    </div>

                    <div className="order-card-body">
                      <div>
                        <strong>{buyerDisplayName}</strong>
                        {buyerPhone && (
                          <p className="order-phone">
                            <MessageCircle size={13} /> {buyerPhone}
                          </p>
                        )}
                        {(o.shipping_address || o.delivery_address) && (
                          <p className="order-address">
                            <MapPin size={13} /> {o.shipping_address || o.delivery_address}
                          </p>
                        )}
                        {(o.notes || o.note) && <p className="order-note">"{o.notes || o.note}"</p>}
                      </div>

                      <div className="order-item-detail">
                        <b>{itemTitle}</b>
                        <span>
                          Taille: {itemSize} · {formatXOF(itemPrice)}
                        </span>
                      </div>
                    </div>

                    <div className="order-card-actions" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <select
                        value={o.status || 'new'}
                        onChange={(e) => handleOrderStatusChange(o.id, e.target.value)}
                      >
                        <option value="new">{isFr ? 'Nouveau' : 'New'}</option>
                        <option value="confirmed">{isFr ? 'Confirmé' : 'Confirmed'}</option>
                        <option value="preparing">{isFr ? 'En préparation' : 'Preparing'}</option>
                        <option value="ready">{isFr ? 'Prêt pour retrait' : 'Ready'}</option>
                        <option value="completed">{isFr ? 'Terminé' : 'Completed'}</option>
                        <option value="cancelled">{isFr ? 'Annulé' : 'Cancelled'}</option>
                      </select>

                      {/* Archiver action for completed orders */}
                      {(o.status === 'completed' || o.status === 'ready') && !o.is_archived && (
                        <button
                          type="button"
                          className="archive-order-btn"
                          onClick={() => handleArchiveOrder(o.id)}
                          style={{
                            background: '#f1f5f9',
                            color: '#334155',
                            border: '1px solid #cbd5e1',
                            borderRadius: '8px',
                            padding: '7px 12px',
                            fontSize: '11px',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            cursor: 'pointer'
                          }}
                          title={isFr ? "Archiver la commande terminée" : "Archive completed order"}
                        >
                          <Archive size={13} />
                          {isFr ? 'Archiver' : 'Archive'}
                        </button>
                      )}

                      {/* Désarchiver action for archived orders */}
                      {o.is_archived && (
                        <button
                          type="button"
                          className="unarchive-order-btn"
                          onClick={() => handleUnarchiveOrder(o.id)}
                          style={{
                            background: '#f8fafc',
                            color: '#475569',
                            border: '1px solid #e2e8f0',
                            borderRadius: '8px',
                            padding: '7px 12px',
                            fontSize: '11px',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            cursor: 'pointer'
                          }}
                          title={isFr ? "Restaurer la commande" : "Restore order"}
                        >
                          <RotateCcw size={13} />
                          {isFr ? 'Désarchiver' : 'Unarchive'}
                        </button>
                      )}

                      {buyerPhone && (
                        <a
                          className="whatsapp-reply-btn"
                          href={buyerWaUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <MessageCircle size={15} />
                          {isFr ? 'Répondre sur WhatsApp' : 'Reply on WhatsApp'}
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-catalog" style={{ padding: '35px 15px' }}>
              <ShoppingBag size={38} />
              <h3>{orderFilterTab === 'archived' ? (isFr ? 'Aucune commande archivée' : 'No archived orders') : (isFr ? 'Aucune commande reçue' : 'No active orders')}</h3>
              <p>
                {orderFilterTab === 'archived'
                  ? (isFr ? 'Vos commandes terminées et archivées apparaîtront ici.' : 'Completed and archived orders will appear here.')
                  : (isFr ? 'Les demandes de commande passées par les acheteurs sur vos articles apparaîtront ici.' : 'Order requests submitted by buyers for your pieces will appear here.')}
              </p>
            </div>
          )}
        </section>
      </section>

      {/* Reusable Add Product Modal with native file picker & Supabase Storage */}
      {showAddModal && (
        <AddProductModal
          vendorId={vendorData?.id}
          onClose={() => setShowAddModal(false)}
          onProductCreated={(newPiece) => {
            // Force immediate state refetch + optimistic update without page refresh
            setProducts((prev) => [newPiece, ...prev.filter((p) => p.id !== newPiece.id)]);
            const toastMsg = isFr ? 'Article publié avec succès !' : 'Piece published successfully!';
            showSuccessToast(toastMsg);
            setNotice(toastMsg);
            loadVendorInfo(false);
            setTimeout(() => setNotice(''), 4000);
          }}
        />
      )}
    </main>
  );
}