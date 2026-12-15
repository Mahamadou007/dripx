import React, { useEffect, useState } from 'react';
import {
  Check,
  X,
  Store,
  ShoppingBag,
  Users,
  ShieldCheck,
  Clock,
  CheckCircle,
  Loader2,
  MessageCircle
} from 'lucide-react';
import {
  supabase,
  formatXOF,
  getPendingVendors,
  buildWhatsAppLink,
  notifyVendorSubscribers,
  subscribeToOrders,
  subscribeToVendors
} from '../supabase';
import { useAuth } from '../auth';
import { useToast } from '../ToastContext';

export default function Admin() {
  const { user, locale } = useAuth();
  const { success: showSuccessToast, info: showInfoToast } = useToast();
  const isFr = locale === 'fr';

  const [pending, setPending] = useState([]);
  const [approvedVendors, setApprovedVendors] = useState([]);
  const [allOrders, setAllOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [actionBusy, setActionBusy] = useState({});

  const loadAdminData = async () => {
    setLoading(true);
    try {
      if (supabase) {
        // 1. Fetch pending vendor applications joined with profiles
        const { data, error } = await supabase
          .from('vendors')
          .select(`
            id,
            business_name,
            store_name,
            phone,
            whatsapp,
            approval_status,
            created_at,
            owner_id,
            profiles:owner_id ( full_name, preferred_locale )
          `)
          .eq('approval_status', 'pending');

        if (error) {
          console.error('Supabase Query Error (Admin pending vendors):', error);
          setPending([]);
        } else {
          setPending(data || []);
        }

        // 2. Fetch approved vendors from Supabase
        const { data: vData, error: vError } = await supabase
          .from('vendors')
          .select('id, store_name, business_name, phone, whatsapp, approval_status, slug, created_at, owner_id')
          .eq('approval_status', 'approved')
          .order('created_at', { ascending: false });

        if (vError) {
          console.error('Supabase Query Error (Admin approved vendors):', vError);
          setApprovedVendors([]);
        } else {
          setApprovedVendors(vData || []);
        }

        // 3. Fetch all orders from Supabase
        const { data: oData, error: oError } = await supabase
          .from('orders')
          .select(`
            *,
            vendors ( id, store_name, business_name, phone, whatsapp ),
            items:order_items ( id, product_title_snapshot, unit_price_xof, size, quantity )
          `)
          .order('created_at', { ascending: false })
          .limit(30);

        if (oError) {
          console.error('Supabase Query Error (Admin orders):', oError);
          setAllOrders([]);
        } else {
          setAllOrders(oData || []);
        }
      } else {
        const pendRes = await getPendingVendors();
        setPending(pendRes.data || []);
        setApprovedVendors([]);
        setAllOrders([]);
      }
    } catch (e) {
      console.error('Supabase Query Error (Admin load catch):', e);
      setPending([]);
      setApprovedVendors([]);
      setAllOrders([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();

    // Subscribe to realtime orders and vendors for instant admin view refresh
    const unsubOrders = subscribeToOrders(() => {
      loadAdminData();
    });

    const unsubVendors = subscribeToVendors(() => {
      loadAdminData();
    });

    return () => {
      unsubOrders();
      unsubVendors();
    };
  }, []);

  const handleReview = async (vendorItem, newStatus) => {
    setActionBusy((prev) => ({ ...prev, [vendorItem.id]: true }));

    try {
      if (supabase) {
        if (newStatus === 'approved') {
          // 1. Update public.vendors set approval_status = 'approved' where id = vendor.id
          const { error: vUpdateErr } = await supabase
            .from('vendors')
            .update({
              approval_status: 'approved'
            })
            .eq('id', vendorItem.id);

          if (vUpdateErr) {
            console.error('Supabase Query Error (Admin vendor approval):', vUpdateErr);
          }

          // 2. Update public.profiles set role = 'vendor' where id = vendor.owner_id
          const targetOwnerId = vendorItem.owner_id || vendorItem.profiles?.id;
          if (targetOwnerId) {
            const { error: pUpdateErr } = await supabase
              .from('profiles')
              .update({ role: 'vendor' })
              .eq('id', targetOwnerId);

            if (pUpdateErr) {
              console.error('Supabase Query Error (Admin profile role promote):', pUpdateErr);
            }
          }

          // Mark any existing products of this vendor as published
          const { error: prodUpdateErr } = await supabase
            .from('products')
            .update({ is_published: true })
            .eq('vendor_id', vendorItem.id);

          if (prodUpdateErr) {
            console.error('Supabase Query Error (Admin products publish):', prodUpdateErr);
          }
        } else if (newStatus === 'rejected') {
          // 1. Update public.vendors set approval_status = 'rejected' where id = vendor.id
          const { error: vRejectErr } = await supabase
            .from('vendors')
            .update({
              approval_status: 'rejected'
            })
            .eq('id', vendorItem.id);

          if (vRejectErr) {
            console.error('Supabase Query Error (Admin vendor rejection):', vRejectErr);
          }
        }
      }

      // Immediately update local state to remove the processed vendor from pending list
      setPending((prev) => prev.filter((v) => v.id !== vendorItem.id));

      // Notify global / realtime listeners so vendor UI updates immediately
      const updatedVendor = { ...vendorItem, approval_status: newStatus };
      notifyVendorSubscribers(updatedVendor, 'UPDATE');

      const storeTitle = vendorItem.business_name || vendorItem.store_name || 'Atelier';

      if (newStatus === 'approved') {
        setApprovedVendors((prev) => [updatedVendor, ...prev]);
        const toastMsg = isFr ? 'Vendeur approuvé !' : 'Vendor approved!';
        showSuccessToast(toastMsg);
        setNotice(
          isFr
            ? `« ${storeTitle} » a été approuvé. Sa vitrine est maintenant active sur DripX+.`
            : `"${storeTitle}" was approved. Their storefront is now live on DripX+.`
        );
      } else {
        const toastMsg = isFr ? 'Candidature refusée.' : 'Application rejected.';
        showInfoToast(toastMsg);
        setNotice(
          isFr
            ? `La candidature de « ${storeTitle} » a été refusée.`
            : `Application for "${storeTitle}" was rejected.`
        );
      }

      setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      console.error('Review error:', err);
    } finally {
      setActionBusy((prev) => ({ ...prev, [vendorItem.id]: false }));
    }
  };

  return (
    <main className="admin-page">
      <section className="admin-hero">
        <p className="eyebrow">DRIPX+ · {isFr ? 'CENTRE DE CONTRÔLE ADMIN' : 'ADMIN CONTROL CENTER'}</p>
        <h1>
          {isFr ? 'LA PLACE DE' : 'MARKETPLACE'}
          <br />
          <em>{isFr ? 'MARCHÉ, MAÎTRISÉE.' : 'MODERATION.'}</em>
        </h1>
        <p>
          {isFr
            ? 'Supervisez la qualité des ateliers, approuvez les nouveaux créateurs et suivez l’activité commerciale partout au Mali.'
            : 'Oversee workshops, approve new creator applications, and monitor marketplace requests across Mali.'}
        </p>
      </section>

      <section className="admin-console">
        <div className="metric-grid admin-metrics">
          <div className="metric">
            <Clock />
            <b>{String((pending || []).length).padStart(2, '0')}</b>
            <span>{isFr ? 'Candidatures en attente' : 'Pending applications'}</span>
          </div>

          <div className="metric">
            <Store />
            <b>{String((approvedVendors || []).length).padStart(2, '0')}</b>
            <span>{isFr ? 'Boutiques actives' : 'Active storefronts'}</span>
          </div>

          <div className="metric">
            <ShoppingBag />
            <b>{String((allOrders || []).length).padStart(2, '0')}</b>
            <span>{isFr ? 'Commandes enregistrées' : 'Marketplace orders'}</span>
          </div>

          <div className="metric">
            <Users />
            <b>Mali</b>
            <span>{isFr ? 'Couverture nationale' : 'National hub'}</span>
          </div>
        </div>

        {notice && (
          <div className="review-notice">
            <CheckCircle size={16} />
            <span>{notice}</span>
          </div>
        )}

        {/* Pending Applications Section */}
        <div className="review-head">
          <div>
            <p className="eyebrow">{isFr ? 'VALIDATION DES BOUTIQUES' : 'STOREFRONT REVIEWS'}</p>
            <h2>{isFr ? 'Demandes d’ouverture d’atelier' : 'Pending vendor signups'}</h2>
          </div>
          <span>
            <Clock size={16} /> {(pending || []).length} {isFr ? 'à examiner' : 'pending'}
          </span>
        </div>

        <div className="applications">
          {loading ? (
            <div className="loading-state" style={{ padding: '40px 0' }}>
              <Loader2 className="spin" size={24} />
              <span>{isFr ? 'Chargement des dossiers…' : 'Loading applications…'}</span>
            </div>
          ) : (pending || []).length > 0 ? (
            (pending || []).map((v) => {
              const displayName = v.business_name || v.store_name || 'Atelier Mali';
              const ownerName = v.profiles?.full_name || v.owner?.full_name || 'Responsable';
              const phoneDisplay = v.phone || v.whatsapp || v.whatsapp_number || '';
              const waTarget = v.whatsapp || v.whatsapp_number || v.phone || '';
              const waMsg = isFr
                ? `Bonjour, je suis l'administrateur DripX+ Mali concernant votre demande pour ${displayName}.`
                : `Hello, this is the DripX+ Mali administrator regarding your application for ${displayName}.`;
              const waUrl = buildWhatsAppLink(waTarget, waMsg);

              return (
                <article className="review-card" key={v.id}>
                  <div className="avatar">
                    {(displayName || 'DX').slice(0, 2).toUpperCase()}
                  </div>

                  <div className="review-info">
                    <span className="verified">
                      <ShieldCheck size={13} /> {isFr ? 'DOSSIER EN ATTENTE' : 'PENDING APPLICATION'}
                    </span>
                    <h3>{displayName}</h3>
                    <p>
                      <strong>{ownerName}</strong>
                      {phoneDisplay && (
                        <>
                          {' '}·{' '}
                          <a href={waUrl} target="_blank" rel="noreferrer" style={{ color: '#168647', fontWeight: 700 }}>
                            <MessageCircle size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '3px' }} />
                            {phoneDisplay}
                          </a>
                        </>
                      )}
                      {v.address && ` · ${v.address}`}
                    </p>
                    {v.description_fr && (
                      <p style={{ marginTop: '4px', fontStyle: 'italic' }}>
                        « {v.description_fr} »
                      </p>
                    )}
                  </div>

                  <div className="review-actions">
                    <button
                      className="reject"
                      disabled={actionBusy[v.id]}
                      onClick={() => handleReview(v, 'rejected')}
                    >
                      <X size={16} />
                      {isFr ? 'Refuser' : 'Reject'}
                    </button>
                    <button
                      className="accept"
                      disabled={actionBusy[v.id]}
                      onClick={() => handleReview(v, 'approved')}
                    >
                      {actionBusy[v.id] ? (
                        <Loader2 className="spin" size={16} />
                      ) : (
                        <Check size={16} />
                      )}
                      {isFr ? 'Approuver' : 'Approve'}
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="empty">
              <CheckCircle size={36} />
              <h3>{isFr ? 'Tout est à jour !' : 'All caught up!'}</h3>
              <p>
                {isFr
                  ? 'Aucune candidature vendeur n’est actuellement en attente d’approbation.'
                  : 'No pending vendor applications awaiting review.'}
              </p>
            </div>
          )}
        </div>

        {/* Global Orders Tracking */}
        <div className="review-head admin-orders">
          <div>
            <p className="eyebrow">{isFr ? 'ACTIVITÉ COMMERCIALE' : 'COMMERCIAL ACTIVITY'}</p>
            <h2>{isFr ? 'Flux des commandes sur la plateforme' : 'Recent marketplace orders'}</h2>
          </div>
          <span>{(allOrders || []).length} {isFr ? 'au total' : 'total'}</span>
        </div>

        {(allOrders || []).length > 0 ? (
          <div className="admin-order-list">
            {(allOrders || []).map((o) => {
              const firstItem = o.items?.[0];
              const title = firstItem?.product_title_snapshot || firstItem?.product_title || 'Pièce DripX+';
              const size = firstItem?.size || 'M';
              const price = o.total_xof || firstItem?.unit_price_xof || 0;
              const vendorName = o.vendors?.store_name || o.vendors?.business_name || o.vendor?.store_name || o.vendor?.business_name || o.vendor_name || 'Boutique';

              return (
                <article key={o.id}>
                  <b>{o.order_number || o.id}</b>
                  <div>
                    <strong>{o.buyer_name || o.buyer}</strong>
                    <span>
                      {title} · Taille {size} · <em>{vendorName}</em>
                    </span>
                  </div>
                  <span>{formatXOF(price)}</span>
                  <em>
                    {o.created_at
                      ? new Date(o.created_at).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : 'Récent'}
                  </em>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty" style={{ padding: '30px' }}>
            <ShoppingBag size={34} />
            <h3>{isFr ? 'Aucune commande enregistrée' : 'No orders recorded'}</h3>
            <p>
              {isFr
                ? 'Les commandes passées par les clients apparaîtront ici en temps réel.'
                : 'Orders submitted by buyers across the marketplace will appear here.'}
            </p>
          </div>
        )}
      </section>
    </main>
  );
}