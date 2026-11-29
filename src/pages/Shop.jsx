import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Loader2, X, ShoppingBag } from 'lucide-react';
import { getProducts, getCategories, subscribeToProducts, supabase } from '../supabase';
import { ProductCard, ProductModal } from '../components';
import { useAuth } from '../auth';

export default function Shop() {
  const { locale } = useAuth();
  const isFr = locale === 'fr';

  const [searchParams, setSearchParams] = useSearchParams();
  const queryParam = searchParams.get('q') || '';
  const catParam = searchParams.get('cat') || 'Tout';
  const vendorParam = searchParams.get('vendor') || '';

  const [search, setSearch] = useState(queryParam);
  const [selectedCat, setSelectedCat] = useState(catParam);
  const [modalProduct, setModalProduct] = useState(null);

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Sync state with URL params
  useEffect(() => {
    if (queryParam !== search) setSearch(queryParam);
    if (catParam !== selectedCat) setSelectedCat(catParam);
  }, [queryParam, catParam]);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      setLoading(true);
      try {
        const [catsRes, prodsRes] = await Promise.all([
          supabase ? supabase.from('categories').select('*').order('name') : getCategories(),
          getProducts({ vendorId: vendorParam || undefined })
        ]);

        if (isMounted) {
          setCategories(catsRes?.data || catsRes || []);
          const prods = Array.isArray(prodsRes) ? prodsRes : prodsRes?.data || [];
          setProducts(prods);
        }
      } catch (err) {
        console.error('Shop load error:', err);
        if (isMounted) {
          setCategories([]);
          setProducts([]);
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
  }, [vendorParam]);

  const handleCategoryChange = (val) => {
    setSelectedCat(val);
    const newParams = new URLSearchParams(searchParams);
    if (!val || val === 'Tout') {
      newParams.delete('cat');
    } else {
      newParams.set('cat', val);
    }
    setSearchParams(newParams);
  };

  const handleSearchChange = (val) => {
    setSearch(val);
    const newParams = new URLSearchParams(searchParams);
    if (val.trim()) {
      newParams.set('q', val);
    } else {
      newParams.delete('q');
    }
    setSearchParams(newParams);
  };

  const filteredProducts = useMemo(() => {
    return (products || []).filter((p) => {
      const pCatId = p.category_id || p.category?.id || '';
      const pCatSlug = p.category?.slug || p.category_slug || '';
      const pCatName = p.category?.name || p.category?.name_fr || p.category?.name_en || p.cat || '';

      const matchesCat =
        !selectedCat ||
        selectedCat === 'Tout' ||
        pCatId === selectedCat ||
        (pCatSlug && pCatSlug.toLowerCase() === selectedCat.toLowerCase()) ||
        (pCatName && pCatName.toLowerCase() === selectedCat.toLowerCase());

      if (!matchesCat) return false;

      // When filtering by vendor (store link), skip text search to avoid 0-result mismatch
      if (vendorParam) return true;

      const q = (search || '').trim().toLowerCase();
      if (!q) return true;

      const title = (p.title || '') + ' ' + (p.title_fr || '') + ' ' + (p.title_en || '');
      const description = (p.description || '') + ' ' + (p.description_fr || '') + ' ' + (p.description_en || '');
      const category = pCatName + ' ' + pCatSlug;
      const vendorName = (p.vendor?.store_name || '') + ' ' + (p.vendor?.business_name || '') + ' ' + (p.vendors?.store_name || '') + ' ' + (p.shop || '');

      const fullSearchText = `${title} ${description} ${category} ${vendorName}`.toLowerCase();

      return fullSearchText.includes(q);
    });
  }, [products, selectedCat, search, vendorParam]);

  const selectedCatObj = (categories || []).find((c) => c.id === selectedCat || c.slug === selectedCat || c.name === selectedCat);
  const selectedCatLabel = selectedCatObj ? (selectedCatObj.name || (isFr ? selectedCatObj.name_fr : selectedCatObj.name_en) || selectedCatObj.slug) : (selectedCat !== 'Tout' ? selectedCat : '');

  return (
    <main className="page">
      <section className="page-title">
        <p className="eyebrow">DRIPX+ · {isFr ? 'CATALOGUE KAYES' : 'KAYES CATALOGUE'}</p>
        <h1>
          {isFr ? 'LA PIÈCE' : 'THE EXACT'}
          <br />
          <em>{isFr ? 'JUSTE.' : 'PIECE.'}</em>
        </h1>
        <p>
          {isFr
            ? 'Explorez les créations masculines des ateliers et tailleurs vérifiés de Kayes.'
            : 'Explore menswear pieces tailored by verified artisans and shops across Kayes.'}
        </p>
      </section>

      <section className="catalog">
        <div className="mobile-search-section" style={{ padding: '0 0 20px 0', borderBottom: '1px solid var(--line)' }}>
          <div className="mobile-search-bar">
            <Search size={19} />
            <input
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={isFr ? 'Rechercher un habit, un atelier…' : 'Search garments, stores…'}
            />
            {search && (
              <button
                type="button"
                className="clear-search"
                onClick={() => handleSearchChange('')}
                style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="category-pills-scroll">
            <button
              type="button"
              className={`category-pill ${selectedCat === 'Tout' || !selectedCat ? 'is-active' : ''}`}
              onClick={() => handleCategoryChange('Tout')}
            >
              {isFr ? 'Tout' : 'All'}
            </button>
            {(categories || []).map((cat) => {
              const isSelected = selectedCat === cat.id || selectedCat === cat.slug || selectedCat === cat.name;
              const label = cat.name || (isFr ? cat.name_fr : cat.name_en) || cat.slug;
              return (
                <button
                  key={cat.id || cat.slug}
                  type="button"
                  className={`category-pill ${isSelected ? 'is-active' : ''}`}
                  onClick={() => handleCategoryChange(cat.id || cat.slug)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active vendor filter banner */}
        {vendorParam && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 14px',
            background: 'var(--surface, #f8f8f8)',
            borderRadius: '10px',
            marginTop: '12px',
            fontSize: '13px',
            fontWeight: 600
          }}>
            <span>{isFr ? 'Filtré par boutique' : 'Filtered by store'}: <em>{queryParam || isFr ? 'Boutique sélectionnée' : 'Selected store'}</em></span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSearchParams({});
              }}
              style={{
                background: 'none',
                border: '1px solid var(--line)',
                borderRadius: '6px',
                padding: '4px 10px',
                cursor: 'pointer',
                fontSize: '11px',
                fontWeight: 700
              }}
            >
              <X size={12} style={{ display: 'inline', marginRight: '3px' }} />
              {isFr ? 'Réinitialiser' : 'Clear'}
            </button>
          </div>
        )}

        <p className="result-count" style={{ marginTop: '16px' }}>
          {(filteredProducts || []).length}{' '}
          {isFr
            ? `pièce${(filteredProducts || []).length > 1 ? 's' : ''} disponible${(filteredProducts || []).length > 1 ? 's' : ''}`
            : `item${(filteredProducts || []).length > 1 ? 's' : ''} available`}
          {selectedCatLabel && ` · ${selectedCatLabel}`}
        </p>

        {loading ? (
          <div className="loading-state">
            <Loader2 className="spin" size={28} />
            <span>{isFr ? 'Chargement du catalogue…' : 'Loading catalogue…'}</span>
          </div>
        ) : (filteredProducts || []).length > 0 ? (
          <div className="product-grid-2col">
            {(filteredProducts || []).map((p) => (
              <ProductCard key={p.id} p={p} onView={setModalProduct} />
            ))}
          </div>
        ) : (
          <div className="empty-catalog">
            <ShoppingBag size={42} />
            <h3>{isFr ? 'Aucun article disponible' : 'No items available'}</h3>
            <p>
              {search || selectedCat !== 'Tout'
                ? isFr
                  ? 'Aucune pièce ne correspond à vos filtres de recherche.'
                  : 'No items match your current search filters.'
                : isFr
                ? 'Aucun article n’a encore été publié dans le catalogue.'
                : 'No items have been published in the catalogue yet.'}
            </p>
            {(search || selectedCat !== 'Tout') && (
              <button
                className="primary"
                onClick={() => {
                  setSearch('');
                  setSelectedCat('Tout');
                  setSearchParams({});
                }}
              >
                {isFr ? 'Réinitialiser les filtres' : 'Reset filters'}
              </button>
            )}
          </div>
        )}
      </section>

      {modalProduct && (
        <ProductModal
          product={modalProduct}
          onClose={() => setModalProduct(null)}
        />
      )}
    </main>
  );
}