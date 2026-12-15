import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  ArrowUpRight,
  Search,
  Package,
  MessageCircle,
  ShieldCheck,
  Loader2,
  Flame,
  Store,
  MapPin,
  ShoppingBag
} from 'lucide-react';
import { getProducts, getApprovedVendors, fetchPopularStores, getCategories, subscribeToProducts, supabase } from '../supabase';
import { ProductCard, ProductModal } from '../components';
import { useAuth } from '../auth';

export default function Home() {
  const { locale } = useAuth();
  const isFr = locale === 'fr';
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCat, setSelectedCat] = useState('Tout');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState(null);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      setLoading(true);
      try {
        const [prodRes, vendRes, catRes] = await Promise.all([
          getProducts(),
          supabase
            ? supabase.from('vendors').select('*').eq('approval_status', 'approved').order('created_at', { ascending: false }).limit(6)
            : fetchPopularStores(6),
          supabase ? supabase.from('categories').select('*').order('name') : getCategories()
        ]);
        if (isMounted) {
          const prods = Array.isArray(prodRes) ? prodRes : prodRes?.data || [];
          setProducts(prods);
          setVendors(vendRes?.data || vendRes || []);
          setCategories(catRes?.data || catRes || []);
        }
      } catch (err) {
        console.error('Home load error:', err);
        if (isMounted) {
          setProducts([]);
          setVendors([]);
          setCategories([]);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadData();

    const unsubscribe = subscribeToProducts(() => {
      loadData();
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/shop?q=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      navigate('/shop');
    }
  };

  const handleCategorySelect = (val) => {
    setSelectedCat(val);
    if (val === 'Tout') {
      navigate('/shop');
    } else {
      navigate(`/shop?cat=${encodeURIComponent(val)}`);
    }
  };

  const filteredPreviewProducts = (products || []).filter((p) => {
    if (selectedCat === 'Tout') return true;
    const pCatId = p.category_id || p.category?.id || '';
    const pCatSlug = p.category?.slug || p.category_slug || '';
    const pCatName = p.category?.name || p.category?.name_fr || '';
    return (
      pCatId === selectedCat ||
      (pCatSlug && pCatSlug.toLowerCase() === selectedCat.toLowerCase()) ||
      (pCatName && pCatName.toLowerCase() === selectedCat.toLowerCase())
    );
  });

  return (
    <main id="top" className="home-main-wrapper">
      {/* Mobile-First Search Bar & Category Pills */}
      <section className="mobile-search-section">
        <form className="mobile-search-bar" onSubmit={handleSearchSubmit}>
          <Search size={18} />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isFr ? 'Rechercher une pièce, un atelier…' : 'Search garments, workshops…'}
          />
        </form>

        <div className="category-pills-scroll">
          <button
            type="button"
            className={`category-pill ${selectedCat === 'Tout' ? 'is-active' : ''}`}
            onClick={() => handleCategorySelect('Tout')}
          >
            {isFr ? 'Tout' : 'All'}
          </button>
          {(categories || []).map((c) => {
            const isSelected = selectedCat === c.id || selectedCat === c.slug || selectedCat === c.name;
            const label = c.name || (isFr ? c.name_fr : c.name_en) || c.slug;
            return (
              <button
                type="button"
                key={c.id || c.slug}
                className={`category-pill ${isSelected ? 'is-active' : ''}`}
                onClick={() => handleCategorySelect(c.id || c.slug)}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Hero Section */}
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <span /> PARTOUT AU MALI
          </p>
          <h1>
            {isFr ? 'LE STYLE DU MALI.' : 'MALIAN MENSWEAR.'}
            <br />
            <em>{isFr ? 'EN MOUVEMENT.' : 'IN MOTION.'}</em>
          </h1>
          <p className="intro">
            {isFr
              ? 'La place de marché où les pièces uniques des tailleurs et créateurs du Mali rencontrent ceux qui les portent.'
              : 'The marketplace connecting authentic menswear tailors and designers across Mali directly with discerning buyers.'}
          </p>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link className="primary" to="/shop">
              {isFr ? 'Explorer la sélection' : 'Explore the Collection'}
              <ChevronRight size={19} />
            </Link>
            <Link className="secondary-btn" to="/vendors">
              {isFr ? 'Les boutiques vérifiées' : 'Verified Stores'}
            </Link>
          </div>
        </div>

        <div className="hero-art">
          <div className="sticker">
            MALI
            <br />
            FIRST <b>✦</b>
          </div>
          <div className="hero-image" />
          <div className="vertical">MADE IN MALI</div>
          <div className="hero-caption">
            <span>01 / 06</span>
            <span>{isFr ? 'LE NOUVEAU STANDARD MALIEN' : 'THE MALIAN UNIFORM'}</span>
          </div>
        </div>
      </section>

      {/* Marquee Banner */}
      <section className="marquee">
        <div>
          DRIP WITH PURPOSE <b>✦</b> PARTOUT AU MALI <b>✦</b> ARTISANAT MASCULIN <b>✦</b> LIVRAISON DANS TOUT LE MALI <b>✦</b> DRIPX+ MALI <b>✦</b>
        </div>
      </section>

      {/* "In Tendency" / Featured Banner Section */}
      <section className="featured-banner-section">
        <div className="featured-banner-card">
          <div className="featured-badge">
            <Flame size={14} />
            <span>{isFr ? 'EN TENDANCE' : 'IN TENDENCY'}</span>
          </div>
          <h2>{isFr ? 'Les Nouveautés au Mali' : 'New Mali Drops'}</h2>
          <p>
            {isFr
              ? 'Sélection exclusive confectionnée par les meilleurs ateliers à travers le Mali.'
              : 'Curated menswear pieces tailored by top workshops across Mali.'}
          </p>
          <Link to="/shop" className="featured-link">
            {isFr ? 'Voir la collection' : 'View collection'}
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </section>

      {/* 2-Column Product Grid */}
      <section className="home-edit">
        <div className="section-head">
          <div>
            <p className="eyebrow">{isFr ? 'DÉCOUVRIR' : 'DISCOVER'}</p>
            <h2>{isFr ? 'La sélection du moment' : 'Curated Highlights'}</h2>
          </div>
          <Link className="text-link" to="/shop">
            {isFr ? 'Voir tout le catalogue' : 'Browse full shop'}
            <ArrowUpRight size={17} />
          </Link>
        </div>

        {loading ? (
          <div className="loading-state">
            <Loader2 className="spin" size={28} />
            <span>{isFr ? 'Chargement des créations…' : 'Loading items…'}</span>
          </div>
        ) : (filteredPreviewProducts || []).length > 0 ? (
          <div className="product-grid-2col">
            {(filteredPreviewProducts || []).slice(0, 6).map((p) => (
              <ProductCard key={p.id} p={p} onView={setSelectedProduct} />
            ))}
          </div>
        ) : (
          <div className="empty-catalog">
            <ShoppingBag size={42} />
            <h3>{isFr ? 'Aucun article disponible' : 'No items available'}</h3>
            <p>
              {isFr
                ? 'Les créations publiées par les ateliers du Mali apparaîtront ici dès leur publication.'
                : 'Pieces published by workshops across Mali will appear here once added.'}
            </p>
            <Link className="primary" to="/shop">
              {isFr ? 'Explorer le catalogue' : 'Browse catalogue'}
            </Link>
          </div>
        )}
      </section>

      {/* "Popular Stores" Horizontal Carousel Section */}
      <section className="popular-stores-section">
        <div className="section-head" style={{ marginBottom: '20px' }}>
          <div>
            <p className="eyebrow">{isFr ? 'ATELIERS RECOMMANDÉS' : 'POPULAR STORES'}</p>
            <h2>{isFr ? 'Boutiques populaires' : 'Popular Stores'}</h2>
          </div>
          <Link className="text-link" to="/vendors">
            {isFr ? 'Voir tous' : 'View all'}
            <ArrowUpRight size={16} />
          </Link>
        </div>

        {loading ? (
          <div className="loading-state">
            <Loader2 className="spin" size={24} />
            <span>{isFr ? 'Chargement des ateliers…' : 'Loading stores…'}</span>
          </div>
        ) : (vendors || []).length > 0 ? (
          <div className="stores-horizontal-carousel">
            {(vendors || []).map((v, i) => {
              const storeName = v.business_name || v.store_name || v.name || 'Atelier Mali';
              const initials = (storeName || 'DX').slice(0, 2).toUpperCase();
              const location = v.city || v.address || 'Mali';

              return (
                <Link
                  to={`/shop?vendor=${v.id}&q=${encodeURIComponent(v.store_name || v.business_name || storeName)}`}
                  key={v.id || i}
                  className="store-carousel-card"
                >
                  <div className="store-avatar-bubble">
                    {v.logo_url ? (
                      <img src={v.logo_url} alt={storeName} />
                    ) : (
                      <span>{initials}</span>
                    )}
                    <span className="store-verified-icon">
                      <ShieldCheck size={12} />
                    </span>
                  </div>
                  <h4>{storeName}</h4>
                  <p className="store-location-sub">
                    <MapPin size={11} /> {(location || '').split(',')[0]}
                  </p>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="empty-catalog">
            <Store size={38} />
            <h3>{isFr ? 'Aucune boutique disponible' : 'No stores available'}</h3>
            <p>
              {isFr
                ? 'Les boutiques approuvées apparaîtront ici dès leur validation.'
                : 'Approved stores will appear here once validated.'}
            </p>
          </div>
        )}
      </section>

      {/* How it works */}
      <section className="how">
        <p className="eyebrow">{isFr ? 'SIMPLE · DIRECT · LOCAL' : 'SIMPLE · DIRECT · LOCAL'}</p>
        <div className="steps">
          {[
            [Search, isFr ? 'Trouvez la pièce' : 'Find your piece', isFr ? 'Explorez les créations des ateliers vérifiés partout au Mali.' : 'Browse tailored items from verified stores across Mali.'],
            [Package, isFr ? 'Envoyez votre demande' : 'Send order request', isFr ? 'Choisissez votre taille et transmettez vos coordonnées en un clic.' : 'Choose your size and submit your contact details directly.'],
            [MessageCircle, isFr ? 'Échangez sur WhatsApp' : 'Connect on WhatsApp', isFr ? 'Organisez le paiement direct et la remise en main propre sans intermédiaire.' : 'Arrange offline payment and handoff directly with the maker.']
          ].map(([Icon, label, body], i) => (
            <div key={label}>
              <span>0{i + 1}</span>
              <Icon />
              <h3>{label}</h3>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </section>

      {selectedProduct && (
        <ProductModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
        />
      )}
    </main>
  );
}