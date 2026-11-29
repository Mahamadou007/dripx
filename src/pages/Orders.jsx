import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, ArrowUpRight, MessageCircle, MapPin, Clock, Loader2, UserRound, ArrowRight, Store, CheckCircle, Package, Trash2 } from 'lucide-react';
import { getUserOrders, getVendorOrders, getVendorByOwner, formatXOF, buildWhatsAppLink, subscribeToOrders, supabase } from '../supabase';
import { useAuth } from '../auth';
import AuthModal from '../AuthModal';

export default function Orders() {
  const { user, profile, locale } = useAuth();
  const isFr = locale === 'fr';

  const isVendor = profile?.role === 'vendor' || profile?.role === 'admin';
  const [activeTab, setActiveTab] = useState('buyer'); // 'buyer' | 'vendor'
  const [buyerOrders, setBuyerOrders] = useState([]);
  const [vendorOrders, setVendorOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const fetchOrders = useCallback(async (showLoading = true) => {
    if (!user) {
      setLoading(false);
      return;
    }
    if (showLoading) setLoading(true);
    try {
      // 1. Fetch Buyer Orders (buyer_id = auth.uid())
      const bRes = await getUserOrders(user.id);
      if (bRes?.error || !bRes?.data) {
        setBuyerOrders([]);
      } else {
        setBuyerOrders(bRes.data);
      }

      // 2. Fetch Vendor Orders: First resolve vendors.id from public.vendors WHERE owner_id = auth.uid()
      if (isVendor) {
        const { data: vData, error: vErr } = await getVendorByOwner(user.id);
        if (vData?.id && !vErr) {
          const vRes = await getVendorOrders(vData.id);
          if (vRes?.error || !vRes?.data) {
            setVendorOrders([]);
          } else {
            setVendorOrders(vRes.data);
          }
        } else {
          setVendorOrders([]);
        }
      }
    } catch (err) {
      console.warn('Orders fetch err:', err);
      setBuyerOrders([]);
      setVendorOrders([]);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [user, isVendor]);

  useEffect(() => {
    fetchOrders(true);

    // Real-time live synchronization on public:orders
    const unsubscribe = subscribeToOrders((newOrder) => {
      fetchOrders(false);
    });

    return () => {
      unsubscribe();
    };
  }, [fetchOrders]);

  const handleDeleteOrder = async (orderId) => {
    if (!confirm(isFr ? "Voulez-vous vraiment supprimer cette commande ?" : "Do you really want to delete this order?")) return;
    if (supabase) {
      const { error } = await supabase.from('orders').delete().eq('id', orderId);
      if (error) {
        alert((isFr ? "Erreur lors de la suppression : " : "Error deleting order: ") + error.message);
        return;
      }
    }
    setBuyerOrders((prev) => prev.filter((o) => (o.id || o.order_number) !== orderId));
  };

  if (!user) {
    return (
      <main className="page">
        <section className="page-title">
          <p className="eyebrow">DRIPX+ · {isFr ? 'VOS COMMANDES' : 'YOUR ORDERS'}</p>
          <h1>
            {isFr ? 'SUIVI DE VOS' : 'TRACK YOUR'}
            <br />
            <em>{isFr ? 'DEMANDES.' : 'REQUESTS.'}</em>
          </h1>
          <p>
            {isFr
              ? 'Connectez-vous pour retrouver l’ensemble de vos demandes d’achat et contacter vos vendeurs.'
              : 'Sign in to view all your order requests and stay in touch with your sellers.'}
          </p>
        </section>

        <section className="catalog" style={{ textAlign: 'center', padding: '60px 5.5vw' }}>
          <div className="empty-catalog">
            <UserRound size={48} />
            <h3>{isFr ? 'Connexion requise' : 'Sign in required'}</h3>
            <p>
              {isFr
                ? 'Pour consulter l’historique de vos commandes, veuillez vous identifier.'
                : 'To view your order history, please sign in with your account.'}
            </p>
            <button className="primary" onClick={() => setAuthModalOpen(true)}>
              {isFr ? 'Se connecter / S’inscrire' : 'Sign In / Register'}
              <ArrowRight size={16} />
            </button>
          </div>
        </section>

        {authModalOpen && <AuthModal onClose={() => setAuthModalOpen(false)} />}
      </main>
    );
  }

  const currentList = activeTab === 'vendor' ? (vendorOrders || []) : (buyerOrders || []);

  return (
    <main className="page">
      <section className="page-title">
        <p className="eyebrow">DRIPX+ · {isFr ? 'SUIVI DES COMMANDES' : 'ORDER TRACKING'}</p>
        <h1>
          {isFr ? 'VOS' : 'YOUR'}
          <br />
          <em>{isFr ? 'COMMANDES.' : 'ORDERS.'}</em>
        </h1>
        <p>
          {isFr
            ? 'Retrouvez vos articles commandés auprès des tailleurs et créateurs de Kayes en temps réel.'
            : 'Track your items ordered from verified tailors and artisans in Kayes in real-time.'}
        </p>

        {/* Tab Toggle for Vendors / Admins */}
        {isVendor && (
          <div className="orders-role-tabs">
            <button
              type="button"
              className={`role-tab-btn ${activeTab === 'buyer' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('buyer')}
            >
              <Package size={15} />
              {isFr ? `Mes achats (${(buyerOrders || []).length})` : `My Purchases (${(buyerOrders || []).length})`}
            </button>
            <button
              type="button"
              className={`role-tab-btn ${activeTab === 'vendor' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('vendor')}
            >
              <Store size={15} />
              {isFr ? `Commandes reçues atelier (${(vendorOrders || []).length})` : `Workshop Orders (${(vendorOrders || []).length})`}
            </button>
          </div>
        )}
      </section>

      <section className="catalog">
        {loading ? (
          <div className="loading-state">
            <Loader2 className="spin" size={28} />
            <span>{isFr ? 'Actualisation de vos commandes…' : 'Updating orders…'}</span>
          </div>
        ) : (currentList || []).length > 0 ? (
          <div className="user-order-grid">
            {(currentList || []).map((o) => {
              const item = o.items?.[0];
              const title = item?.product_title_snapshot || item?.product_title || o.product || 'Article DripX+';
              const size = item?.size || o.size || 'M';
              const price = o.total_xof || item?.unit_price_xof || o.total || 0;
              const vendorObj = o.vendors || o.vendor;
              const shopName = vendorObj?.business_name || vendorObj?.store_name || o.vendor_name || 'Atelier Kayes';
              const contactPhone = activeTab === 'vendor' ? (o.buyer?.phone || o.buyer_phone || o.phone) : (vendorObj?.whatsapp || vendorObj?.whatsapp_number || vendorObj?.phone || '22370000000');
              const customerName = o.buyer?.full_name || o.buyer_name || o.buyer || 'Client';

              const waMsg = isFr
                ? `Bonjour, je vous contacte au sujet de la commande #${o.order_number || o.id} pour "${title}" (Taille ${size}).`
                : `Hello, I am contacting you regarding order #${o.order_number || o.id} for "${title}" (Size ${size}).`;
              const waUrl = buildWhatsAppLink(contactPhone, waMsg);

              return (
                <article className="user-order-card" key={o.id || o.order_number}>
                  <div className="user-order-head">
                    <div>
                      <p className="eyebrow">{activeTab === 'vendor' ? customerName : shopName}</p>
                      <h3>{title}</h3>
                    </div>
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
                        : o.status === 'cancelled'
                        ? isFr ? 'Annulé' : 'Cancelled'
                        : o.status}
                    </span>
                  </div>

                  <div className="user-order-details">
                    <p>
                      <strong>{isFr ? 'Taille' : 'Size'}:</strong> {size}
                    </p>
                    <p>
                      <strong>{isFr ? 'Total' : 'Total'}:</strong> {formatXOF(price)}
                    </p>
                    <p>
                      <strong>{isFr ? 'N° Commande' : 'Order #'}:</strong> {o.order_number || o.id}
                    </p>
                    {o.created_at && (
                      <p>
                        <Clock size={12} style={{ display: 'inline', marginRight: '3px' }} />
                        {new Date(o.created_at).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </p>
                    )}
                    {(o.shipping_address || o.delivery_address) && (
                      <p style={{ gridColumn: 'span 2' }}>
                        <MapPin size={12} style={{ display: 'inline', marginRight: '3px' }} />
                        {o.shipping_address || o.delivery_address}
                      </p>
                    )}
                    {(o.notes || o.note) && (
                      <p style={{ gridColumn: 'span 2', fontStyle: 'italic', fontSize: '11px', opacity: 0.9 }}>
                        <strong>Note:</strong> {o.notes || o.note}
                      </p>
                    )}
                  </div>

                  <div className="user-order-actions" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <a
                      className="whatsapp"
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ marginTop: 0, padding: '9px 14px', fontSize: '11px' }}
                    >
                      <MessageCircle size={15} />
                      {activeTab === 'vendor'
                        ? (isFr ? 'Écrire au client sur WhatsApp' : 'WhatsApp Buyer')
                        : (isFr ? 'Écrire au vendeur sur WhatsApp' : 'WhatsApp Seller')}
                    </a>

                    {activeTab === 'buyer' && (o.status === 'pending' || o.status === 'new' || !o.status) && (
                      <button
                        type="button"
                        className="delete-order-btn"
                        onClick={() => handleDeleteOrder(o.id)}
                        style={{
                          background: '#fee2e2',
                          color: '#b91c1c',
                          border: '1px solid #fecaca',
                          borderRadius: '8px',
                          padding: '9px 13px',
                          fontSize: '11px',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          cursor: 'pointer'
                        }}
                        title={isFr ? "Supprimer la commande" : "Delete order"}
                      >
                        <Trash2 size={13} />
                        {isFr ? 'Supprimer la commande' : 'Delete Order'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-catalog">
            <ShoppingBag size={42} />
            <h3>{isFr ? 'Aucune commande pour le moment' : 'No orders yet'}</h3>
            <p>
              {isFr
                ? 'Vous n’avez pas encore de commande enregistrée dans cet onglet.'
                : 'You have no orders recorded in this tab yet.'}
            </p>
            <Link className="primary" to="/shop">
              {isFr ? 'Découvrir la sélection' : 'Explore the collection'}
              <ArrowUpRight size={16} />
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}