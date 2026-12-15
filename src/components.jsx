import React, { useState, useEffect } from 'react';
import { ArrowUpRight, ChevronRight, Check, X, MessageCircle, Heart, Loader2, AlertCircle, Smartphone } from 'lucide-react';
import { formatXOF, buildWhatsAppLink, formatMalianWhatsAppNumber, createOrder, createSasPayPayment, resolveVendorCity, supabase, notifyOrderSubscribers } from './supabase';
import { useAuth } from './auth';
import { useToast } from './ToastContext';

export function ProductCard({ p, onView }) {
  const { locale } = useAuth();
  const isFr = locale === 'fr';

  const title = isFr ? (p?.title_fr || p?.title) : (p?.title_en || p?.title_fr || p?.title);
  const vendorData = Array.isArray(p?.vendors) ? p.vendors[0] : p?.vendors;
  const storeName = vendorData?.store_name || vendorData?.business_name || p?.vendor?.store_name || p?.vendor?.business_name || p?.vendor_name || p?.shop || 'Boutique';
  const vendorCity = resolveVendorCity(vendorData || p?.vendor || p, 'Mali');
  const price = p?.price_xof || p?.price;
  const image = p?.image_url || p?.image || p?.cover_url || 'https://via.placeholder.com/300';
  const tag = p?.tag || (p?.stock_status === 'low_stock' ? (isFr ? 'Stock bas' : 'Low stock') : null);
  const sizes = p?.sizes && Array.isArray(p.sizes) ? (p.sizes || []).slice(0, 4) : ['S', 'M', 'L', 'XL'];
  const colors = p?.colors && Array.isArray(p.colors) ? p.colors : ['#212121', '#3e2723'];

  const [liked, setLiked] = useState(() => {
    try {
      const stored = localStorage.getItem(`dx_wishlist_${p?.id}`);
      return Boolean(stored);
    } catch {
      return false;
    }
  });

  const toggleLike = (e) => {
    e.stopPropagation();
    const next = !liked;
    setLiked(next);
    try {
      if (next) {
        localStorage.setItem(`dx_wishlist_${p?.id}`, 'true');
      } else {
        localStorage.removeItem(`dx_wishlist_${p?.id}`);
      }
    } catch (err) {
      console.warn(err);
    }
  };

  return (
    <article className="product-card-modern" onClick={() => onView(p)}>
      <div className="product-card-media">
        <img
          src={image}
          alt={title}
          loading="lazy"
          className="w-full h-full object-cover rounded-t-lg"
          onError={(e) => {
            e.currentTarget.src = 'https://via.placeholder.com/300';
          }}
        />
        {tag && <span className="product-badge">{tag}</span>}
        
        {/* Wishlist Heart Icon Button Overlay */}
        <button
          type="button"
          className={`wishlist-heart-btn ${liked ? 'is-liked' : ''}`}
          onClick={toggleLike}
          aria-label={liked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        >
          <Heart size={16} fill={liked ? '#ff3a18' : 'none'} color={liked ? '#ff3a18' : '#fff'} />
        </button>

        <button
          type="button"
          className="quick-add-btn"
          aria-label={isFr ? `Voir ${title}` : `View ${title}`}
          onClick={(e) => {
            e.stopPropagation();
            onView(p);
          }}
        >
          +
        </button>
      </div>

      <div className="product-card-details">
        <div className="product-vendor-meta">
          <span className="product-shop-label">{storeName}</span>
          <span className="product-city-pill">{vendorCity}</span>
        </div>
        <h3 className="product-title-heading">{title}</h3>

        {/* Sizes and Color Palette Dots */}
        <div className="product-attributes-row">
          <div className="size-tags-list">
            {(sizes || []).map((s) => (
              <span key={s} className="mini-size-tag">
                {s}
              </span>
            ))}
          </div>

          <div className="color-dots-list">
            {(colors || []).map((c, i) => (
              <span
                key={i}
                className="color-dot"
                style={{ backgroundColor: c }}
                title={`Couleur ${i + 1}`}
              />
            ))}
          </div>
        </div>

        <div className="product-price-row">
          <b className="product-price-val">{formatXOF(price)}</b>
          <span className="view-piece-cta">
            {isFr ? 'Commander' : 'Request'}
            <ArrowUpRight size={13} />
          </span>
        </div>
      </div>
    </article>
  );
}

export function ProductModal({ product, onClose, onOrderCreated, fetchOrders }) {
  const { user, profile, locale } = useAuth();
  const { success: showSuccessToast, error: showErrorToast } = useToast();
  const isFr = locale === 'fr';

  const [vendorStore, setVendorStore] = useState(null);

  // Normalize vendors from Supabase (could be array or object depending on FK setup)
  const inlineVendor = Array.isArray(product?.vendors) ? product.vendors[0] : product?.vendors;

  useEffect(() => {
    async function fetchVendorInfo() {
      // If inline vendor data already has a store_name, use it directly
      if (inlineVendor?.store_name || inlineVendor?.business_name) {
        setVendorStore(inlineVendor);
        return;
      }
      if (product?.vendor?.store_name) {
        setVendorStore(product.vendor);
        return;
      }
      // Fallback: fetch vendor by vendor_id if inline data is missing
      const targetVendorId = product?.vendor_id || inlineVendor?.id || product?.vendor?.id;
      if (targetVendorId && supabase) {
        try {
          let { data, error: vErr } = await supabase
            .from('vendors')
            .select('id, store_name, business_name, phone, whatsapp, whatsapp_number, address, city')
            .eq('id', targetVendorId)
            .maybeSingle();
          if (vErr) {
            const fallback = await supabase
              .from('vendors')
              .select('id, store_name, business_name, phone, whatsapp, whatsapp_number, address')
              .eq('id', targetVendorId)
              .maybeSingle();
            data = fallback.data;
          }
          if (data) setVendorStore(data);
        } catch (e) {
          console.warn('Vendor fetch error:', e);
        }
      }
    }
    fetchVendorInfo();
  }, [product]);

  // Derive storeName and vendorPhone from the best available vendor source
  const resolvedVendor = vendorStore || inlineVendor || product?.vendor;
  const storeName = resolvedVendor?.store_name || resolvedVendor?.business_name || product?.vendor_name || 'Boutique';
  const resolvedCity = resolveVendorCity(resolvedVendor || product, 'Mali').toUpperCase();
  const rawVendorPhone = resolvedVendor?.whatsapp || resolvedVendor?.phone || resolvedVendor?.whatsapp_number || '';
  const vendorPhone = formatMalianWhatsAppNumber(rawVendorPhone);

  const title = isFr ? (product?.title_fr || product?.title) : (product?.title_en || product?.title_fr || product?.title || 'Article');
  const price = product?.price_xof || product?.price || 0;
  const image = product?.image_url || product?.image || product?.cover_url || 'https://via.placeholder.com/300';
  const availableSizes = product?.sizes && product.sizes.length ? product.sizes : ['S', 'M', 'L', 'XL'];
  const description = isFr 
    ? (product?.description_fr || 'Article confectionné artisanalement par ce vendeur vérifié au Mali. Livraison partout au Mali ou remise en main propre.')
    : (product?.description_en || product?.description_fr || 'Handcrafted menswear piece by verified seller in Mali. Nationwide delivery or direct handoff.');

  const [sent, setSent] = useState(false);
  const [selectedSize, setSelectedSize] = useState(availableSizes[0] || 'Unique');
  const [form, setForm] = useState({
    buyer: profile?.full_name || user?.user_metadata?.full_name || '',
    phone: profile?.phone || user?.user_metadata?.phone || '',
    address: '',
    note: ''
  });
  const [busy, setBusy] = useState(false);
  const [saspayBusy, setSaspayBusy] = useState(false);
  const [error, setError] = useState('');

  // WhatsApp URL for post-order success link
  const whatsappUrl = vendorPhone ? `https://wa.me/${vendorPhone}?text=${encodeURIComponent(`Bonjour ${storeName}, je viens de passer une commande pour "${product?.title || title}" sur DripX+.`)}` : '#';

  const update = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  };

  const handlePlaceOrder = async (paymentMode = 'whatsapp') => {
    const buyerName = form.buyer.trim();
    const buyerPhone = form.phone.trim();
    const buyerAddress = form.address.trim();
    const buyerNotes = form.note.trim();

    // 1. Validation: Name, Phone (at least 8 digits), and Address
    if (!buyerName) {
      setError(isFr ? 'Veuillez renseigner votre nom complet.' : 'Please provide your full name.');
      return;
    }
    if (!buyerPhone) {
      setError(isFr ? 'Veuillez renseigner votre numéro de téléphone.' : 'Please provide your phone number.');
      return;
    }
    const formattedBuyerPhone = formatMalianWhatsAppNumber(buyerPhone);
    const cleanedDigits = buyerPhone.replace(/\D/g, '');
    if (!formattedBuyerPhone || cleanedDigits.length < 8) {
      setError(isFr ? 'Veuillez saisir un numéro de téléphone malien valide (au moins 8 chiffres).' : 'Please enter a valid Malian phone number (at least 8 digits).');
      return;
    }
    if (!buyerAddress) {
      setError(isFr ? 'Veuillez renseigner votre adresse de livraison.' : 'Please provide your shipping address.');
      return;
    }

    if (paymentMode === 'saspay') {
      setSaspayBusy(true);
    } else {
      setBusy(true);
    }
    setError('');

    try {
      const vendorId = product?.vendor_id || vendorStore?.id || product?.vendor?.id || product?.vendors?.id || null;
      const sizeVal = selectedSize || 'Unique';
      const priceNum = Number(product?.price_xof || product?.price || 0);

      let createdOrder = null;

      if (supabase) {
        // Ensure profile exists if user is logged in
        if (user?.id) {
          try {
            const { data: pCheck } = await supabase.from('profiles').select('id').eq('id', user.id).maybeSingle();
            if (!pCheck) {
              await supabase.from('profiles').insert([{
                id: user.id,
                full_name: buyerName,
                phone: formattedBuyerPhone,
                role: 'buyer'
              }]);
            }
          } catch (pe) {
            console.warn('Profile sync notice:', pe);
          }
        }

        // Insert into public.orders
        const { data: newOrder, error: orderErr } = await supabase
          .from('orders')
          .insert([{
            buyer_id: user?.id || null,
            vendor_id: product?.vendor_id || vendorId,
            buyer_name: buyerName,
            buyer_phone: formatMalianWhatsAppNumber(buyerPhone),
            shipping_address: buyerAddress,
            notes: buyerNotes || '',
            total_xof: Number(product?.price_xof || priceNum),
            status: 'pending'
          }])
          .select()
          .single();

        if (orderErr) {
          console.error("Order Creation Failed:", orderErr);
          alert("Erreur lors de la création de la commande : " + orderErr.message);
          setError(orderErr.message);
          return;
        }

        // Insert order item snapshot
        if (newOrder) {
          const { error: itemErr } = await supabase.from('order_items').insert([{
            order_id: newOrder.id,
            product_id: product?.id,
            product_title_snapshot: title,
            unit_price_xof: priceNum,
            size: sizeVal
          }]);

          if (itemErr) {
            console.error("Order item error:", itemErr);
          }

          createdOrder = newOrder;
          notifyOrderSubscribers(newOrder, 'INSERT');
        }
      } else {
        const res = await createOrder({
          product,
          size: sizeVal,
          buyer: buyerName,
          phone: formattedBuyerPhone,
          address: buyerAddress,
          note: buyerNotes,
          userId: user?.id
        });
        createdOrder = res?.data;
      }

      if (onOrderCreated && createdOrder) {
        onOrderCreated(createdOrder);
      }

      // Sync buyer and vendor order lists in background
      if (typeof fetchOrders === 'function') fetchOrders();

      if (paymentMode === 'saspay') {
        const returnUrl = `${window.location.origin}/orders?payment=callback&orderId=${encodeURIComponent(createdOrder?.id || '')}`;
        const { data: payData, error: payErr } = await createSasPayPayment({
          orderId: createdOrder?.id,
          amount: priceNum,
          customerPhone: formattedBuyerPhone,
          customerName: buyerName,
          customerEmail: user?.email || undefined,
          returnUrl,
          description: `${title} (${sizeVal}) · DripX+`
        });

        if (payErr || !payData?.checkoutUrl) {
          const payErrMsg = payErr?.message || (isFr
            ? 'Commande enregistrée, mais le service Mobile Money SasPay est indisponible. Vous pouvez réessayer depuis Mes Commandes ou contacter le vendeur sur WhatsApp.'
            : 'Order saved, but SasPay Mobile Money is currently unavailable. You can retry from My Orders or contact the seller on WhatsApp.');
          setError(payErrMsg);
          showErrorToast(payErrMsg);
          return;
        }

        showSuccessToast(isFr ? 'Redirection vers SasPay Mobile Money…' : 'Redirecting to SasPay Mobile Money…');
        window.location.href = payData.checkoutUrl;
        return;
      }

      // Automated WhatsApp Redirection
      const message = `Bonjour ${storeName}, je viens de passer la commande suivante sur DripX+ :

📦 Article : ${title}
📏 Taille : ${sizeVal}
💰 Prix : ${priceNum} XOF
👤 Client : ${buyerName}
📞 Tél : +${formattedBuyerPhone}
📍 Adresse : ${buyerAddress}
${buyerNotes ? `📝 Note : ${buyerNotes}` : ''}

Merci de me confirmer la prise en charge !`;

      const waUrl = vendorPhone ? `https://wa.me/${vendorPhone}?text=${encodeURIComponent(message)}` : null;

      showSuccessToast(isFr ? 'Commande créée avec succès !' : 'Order placed successfully!');

      // Close modal and redirect to WhatsApp
      if (typeof onClose === 'function') {
        onClose();
      }
      if (waUrl) {
        window.open(waUrl, '_blank');
      }
    } catch (err) {
      console.error("Submit order error:", err);
      const errMsg = err.message || (isFr ? 'Erreur lors de la création de la commande' : 'Error creating order request');
      setError(errMsg);
      showErrorToast(errMsg);
    } finally {
      setBusy(false);
      setSaspayBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    await handlePlaceOrder('whatsapp');
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Fermer">
          <X size={18} />
        </button>

        {!sent ? (
          <>
            <img
              src={image}
              alt={title}
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.src = 'https://via.placeholder.com/300';
              }}
            />
            <div className="modal-content">
              <p className="eyebrow">{storeName.toUpperCase()} · {resolvedCity}</p>
              <h2>{title}</h2>
              <b className="price">{formatXOF(price)}</b>
              <p>{description}</p>

              <label>{isFr ? 'Choisir votre taille' : 'Select your size'}</label>
              <div className="sizes">
                {(availableSizes || []).map((s) => (
                  <button
                    type="button"
                    className={selectedSize === s ? 'selected' : ''}
                    key={s}
                    onClick={() => setSelectedSize(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <label>{isFr ? 'Vos coordonnées de livraison' : 'Your contact details'}</label>
              <form onSubmit={submit}>
                <div className="form">
                  <input
                    name="buyer"
                    value={form.buyer}
                    onChange={update}
                    placeholder={isFr ? 'Nom complet' : 'Full name'}
                    required
                  />
                  <input
                    name="phone"
                    value={form.phone}
                    onChange={update}
                    placeholder={isFr ? 'Téléphone WhatsApp (ex: 70000000 ou 223...)' : 'WhatsApp phone'}
                    required
                  />
                  <input
                    name="address"
                    value={form.address}
                    onChange={update}
                    placeholder={isFr ? 'Ville, Quartier / Adresse de livraison (ex: Bamako, Badalabougou)' : 'City, Neighborhood / Address (e.g. Bamako, Badalabougou)'}
                    required
                  />
                  <textarea
                    name="note"
                    value={form.note}
                    onChange={update}
                    placeholder={isFr ? 'Un mot pour le tailleur (ajustement, date…)' : 'Note for tailor…'}
                  />
                </div>

                {error && (
                  <p className="form-error">
                    <AlertCircle size={14} /> {error}
                  </p>
                )}

                <button className="primary full" type="submit" disabled={busy || saspayBusy}>
                  {busy ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      {isFr ? 'Enregistrement de la commande…' : 'Submitting order…'}
                    </>
                  ) : (
                    <>
                      {isFr ? 'Confirmer la demande' : 'Submit Order Request'}
                      <ChevronRight size={18} />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="saspay-btn full"
                  style={{ marginTop: '8px' }}
                  disabled={busy || saspayBusy}
                  onClick={() => handlePlaceOrder('saspay')}
                >
                  {saspayBusy ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      {isFr ? 'Initialisation SasPay…' : 'Starting SasPay…'}
                    </>
                  ) : (
                    <>
                      <Smartphone size={16} />
                      {isFr ? 'Payer via Mobile Money (SasPay)' : 'Pay via Mobile Money (SasPay)'}
                    </>
                  )}
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="sent">
            <div className="sent-icon">
              <Check size={28} />
            </div>
            <h2>{isFr ? 'Commande passée avec succès !' : 'Order placed successfully!'}</h2>
            <p>
              {isFr
                ? `Votre demande pour « ${title} » (${formatXOF(price)}) a bien été transmise à ${storeName}. Vous pouvez la retrouver dans l'onglet Commandes.`
                : `Your request for "${title}" (${formatXOF(price)}) was submitted to ${storeName}. You can track it in your Orders tab.`}
            </p>

            <a
              className="whatsapp"
              target="_blank"
              rel="noreferrer"
              href={whatsappUrl}
            >
              <MessageCircle size={18} />
              {isFr ? 'Écrire au vendeur sur WhatsApp' : 'Message seller on WhatsApp'}
            </a>

            <button className="text-link" onClick={onClose}>
              {isFr ? 'Fermer' : 'Close'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}