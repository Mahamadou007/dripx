import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin, ShieldCheck, MessageCircle, Loader2, Store } from 'lucide-react';
import { getApprovedVendors, buildWhatsAppLink, MALIAN_CITIES, resolveVendorCity } from '../supabase';
import { useAuth } from '../auth';

export default function Vendors() {
  const { locale } = useAuth();
  const isFr = locale === 'fr';

  const [vendors, setVendors] = useState([]);
  const [selectedCity, setSelectedCity] = useState('Tout');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function load() {
      setLoading(true);
      try {
        const res = await getApprovedVendors();
        if (isMounted) {
          if (res?.error || !res?.data) {
            setVendors([]);
          } else {
            setVendors(res.data);
          }
        }
      } catch (e) {
        console.error('Vendors load error:', e);
        if (isMounted) setVendors([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  const filteredVendors = (vendors || []).filter((v) => {
    if (selectedCity === 'Tout') return true;
    const cityVal = resolveVendorCity(v, '');
    const addrVal = String(v.address || '').toLowerCase();
    return cityVal.toLowerCase() === selectedCity.toLowerCase() || addrVal.includes(selectedCity.toLowerCase());
  });

  return (
    <main className="page">
      <section className="page-title">
        <p className="eyebrow">DRIPX+ · {isFr ? 'COMMUNAUTÉ MALI' : 'MALI COMMUNITY'}</p>
        <h1>
          {isFr ? 'LES BONNES' : 'THE VERIFIED'}
          <br />
          <em>{isFr ? 'ADRESSES.' : 'WORKSHOPS.'}</em>
        </h1>
        <p>
          {isFr
            ? 'Découvrez les ateliers et créateurs masculins approuvés partout au Mali. Contactez-les directement pour vos confections.'
            : 'Discover approved menswear workshops and tailors across Mali. Contact them directly for custom cuts and orders.'}
        </p>

        <div className="category-pills-scroll" style={{ marginTop: '14px' }}>
          <button
            type="button"
            className={`category-pill ${selectedCity === 'Tout' ? 'is-active' : ''}`}
            onClick={() => setSelectedCity('Tout')}
          >
            {isFr ? 'Tout le Mali' : 'All Mali'}
          </button>
          {MALIAN_CITIES.map((city) => (
            <button
              key={city}
              type="button"
              className={`category-pill ${selectedCity === city ? 'is-active' : ''}`}
              onClick={() => setSelectedCity(city)}
            >
              {city}
            </button>
          ))}
        </div>
      </section>

      <section className="vendors-directory">
        {loading ? (
          <div className="loading-state">
            <Loader2 className="spin" size={28} />
            <span>{isFr ? 'Chargement des ateliers…' : 'Loading workshops…'}</span>
          </div>
        ) : (filteredVendors || []).length > 0 ? (
          (filteredVendors || []).map((v, i) => {
            const storeName = v.business_name || v.store_name || v.name || 'Atelier Mali';
            const desc = isFr ? (v.description_fr || v.description) : (v.description_en || v.description_fr || v.description);
            const vendorCity = resolveVendorCity(v, '');
            const rawAddress = v.address || '';
            const locationDisplay = vendorCity
              ? (rawAddress && !rawAddress.toLowerCase().includes(vendorCity.toLowerCase())
                  ? `${vendorCity} · ${rawAddress}`
                  : (rawAddress || `${vendorCity}, Mali`))
              : (rawAddress || 'Mali');
            const phone = v.whatsapp || v.whatsapp_number || v.phone || '22370000000';
            const waMsg = isFr
              ? `Bonjour ${storeName}, je vous contacte depuis la place de marché DripX+ au Mali.`
              : `Hello ${storeName}, I am contacting you from the DripX+ marketplace in Mali.`;
            const waUrl = buildWhatsAppLink(phone, waMsg);

            return (
              <article className="storefront" key={v.id || i}>
                <div className="store-no">0{i + 1}</div>
                <div>
                  <span className="verified">
                    <ShieldCheck size={14} /> {isFr ? 'ATELIER APPROUVÉ' : 'VERIFIED STORE'}
                  </span>
                  <h2>{storeName}</h2>
                  <p>{desc}</p>
                  <p className="store-meta">
                    <MapPin size={14} /> {locationDisplay}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <a
                    className="icon-action-btn wa-icon"
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={isFr ? 'Contacter sur WhatsApp' : 'Contact on WhatsApp'}
                  >
                    <MessageCircle size={18} />
                  </a>
                  <Link
                    className="icon-action-btn"
                    to={`/shop?q=${encodeURIComponent(storeName)}`}
                    title={isFr ? 'Voir les créations' : 'View products'}
                  >
                    <ArrowUpRight size={18} />
                  </Link>
                </div>
              </article>
            );
          })
        ) : (
          <div className="empty-catalog">
            <Store size={42} />
            <h3>{isFr ? 'Aucune boutique disponible' : 'No stores available'}</h3>
            <p>
              {isFr
                ? 'Aucune boutique approuvée n’est actuellement répertoriée pour cette zone au Mali.'
                : 'No approved stores are currently listed for this area in Mali.'}
            </p>
          </div>
        )}
      </section>
    </main>
  );
}