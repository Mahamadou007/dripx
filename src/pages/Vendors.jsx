import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin, ShieldCheck, MessageCircle, Loader2, Store } from 'lucide-react';
import { getApprovedVendors, buildWhatsAppLink } from '../supabase';
import { useAuth } from '../auth';

export default function Vendors() {
  const { locale } = useAuth();
  const isFr = locale === 'fr';

  const [vendors, setVendors] = useState([]);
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

  return (
    <main className="page">
      <section className="page-title">
        <p className="eyebrow">DRIPX+ · {isFr ? 'COMMUNAUTÉ KAYES' : 'KAYES COMMUNITY'}</p>
        <h1>
          {isFr ? 'LES BONNES' : 'THE VERIFIED'}
          <br />
          <em>{isFr ? 'ADRESSES.' : 'WORKSHOPS.'}</em>
        </h1>
        <p>
          {isFr
            ? 'Découvrez les ateliers et créateurs masculins approuvés de Kayes. Contactez-les directement pour vos confections.'
            : 'Discover approved menswear workshops and tailors in Kayes. Contact them directly for custom cuts and orders.'}
        </p>
      </section>

      <section className="vendors-directory">
        {loading ? (
          <div className="loading-state">
            <Loader2 className="spin" size={28} />
            <span>{isFr ? 'Chargement des ateliers…' : 'Loading workshops…'}</span>
          </div>
        ) : (vendors || []).length > 0 ? (
          (vendors || []).map((v, i) => {
            const storeName = v.business_name || v.store_name || v.name || 'Atelier Kayes';
            const desc = isFr ? (v.description_fr || v.description) : (v.description_en || v.description_fr || v.description);
            const address = v.address || 'Kayes, Mali';
            const phone = v.whatsapp || v.whatsapp_number || v.phone || '22370000000';
            const waMsg = isFr
              ? `Bonjour ${storeName}, je vous contacte depuis la place de marché DripX+ à Kayes.`
              : `Hello ${storeName}, I am contacting you from the DripX+ marketplace in Kayes.`;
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
                    <MapPin size={14} /> {address}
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
                ? 'Aucune boutique approuvée n’est actuellement répertoriée à Kayes.'
                : 'No approved stores are currently listed in Kayes.'}
            </p>
          </div>
        )}
      </section>
    </main>
  );
}