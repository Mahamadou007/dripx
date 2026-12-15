import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Search,
  Plus,
  ShoppingBag,
  UserRound,
  Globe2,
  LogOut,
  ChevronDown,
  ShieldCheck,
  Store,
  SlidersHorizontal,
  Package,
  Sun,
  Moon
} from 'lucide-react';
import { useAuth } from './auth';
import AuthModal from './AuthModal';
import VendorApplicationModal from './VendorApplicationModal';
import AddProductModal from './AddProductModal';

const navClass = ({ isActive }) => (isActive ? 'is-active' : '');

export function Layout() {
  const { user, profile, loading, signOut, locale, toggleLocale, theme, toggleTheme } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [authOpen, setAuthOpen] = useState(false);
  const [authDefaultMode, setAuthDefaultMode] = useState('signin');
  const [authIntentMsg, setAuthIntentMsg] = useState('');
  const [vendorPendingAfterAuth, setVendorPendingAfterAuth] = useState(false);
  const [applicationOpen, setApplicationOpen] = useState(false);
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');

  const isFr = locale === 'fr';
  const role = profile?.role || user?.user_metadata?.role || 'buyer';
  const canManageVendor = role === 'vendor' || role === 'admin';
  const isAdmin = role === 'admin';

  const bottomClass = (path) => (location.pathname === path ? 'is-active' : '');

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')?.[0] ||
    (isFr ? 'Mon compte' : 'My Account');

  const initials = (displayName || 'DX').slice(0, 2).toUpperCase();

  const handleCenterActionClick = () => {
    if (!user) {
      setAuthDefaultMode('signup');
      setAuthIntentMsg(
        isFr
          ? 'Créez votre compte pour ouvrir votre atelier et publier vos confections.'
          : 'Create your account to open your store and publish designs.'
      );
      setVendorPendingAfterAuth(true);
      setAuthOpen(true);
    } else if (canManageVendor) {
      setAddProductOpen(true);
    } else {
      setApplicationOpen(true);
    }
  };

  const startVendorFlow = () => {
    if (!user) {
      setAuthDefaultMode('signup');
      setAuthIntentMsg(
        isFr
          ? 'Créez votre compte pour ouvrir votre atelier vendeur sur DripX+.'
          : 'Create your account to open your vendor store on DripX+.'
      );
      setVendorPendingAfterAuth(true);
      setAuthOpen(true);
    } else if (canManageVendor) {
      navigate('/vendor/dashboard');
    } else {
      setApplicationOpen(true);
    }
  };

  const handleAuthSuccess = () => {
    if (vendorPendingAfterAuth) {
      setVendorPendingAfterAuth(false);
      setApplicationOpen(true);
    }
  };

  const handleHeaderSearchSubmit = (e) => {
    e.preventDefault();
    if (headerSearch.trim()) {
      navigate(`/shop?q=${encodeURIComponent(headerSearch.trim())}`);
    } else {
      navigate('/shop');
    }
  };

  return (
    <>
      {/* Mobile Top Header (<768px) */}
      <header className="mobile-top-header">
        <Link className="brand" to="/">
          <span>DRIPX</span>
          <b>+</b>
        </Link>

        <div className="mobile-header-actions">
          {/* Quick Action Icon (Cart/Orders icon for Buyers; Store Management icon for Vendors) */}
          {canManageVendor ? (
            <Link
              to="/vendor/dashboard"
              className="mobile-header-icon-btn"
              aria-label={isFr ? 'Espace Vendeur' : 'Vendor Dashboard'}
              title={isFr ? 'Espace Vendeur' : 'Vendor Dashboard'}
            >
              <Store size={20} />
            </Link>
          ) : (
            <Link
              to="/orders"
              className="mobile-header-icon-btn"
              aria-label={isFr ? 'Mes Commandes' : 'My Orders'}
              title={isFr ? 'Mes Commandes' : 'My Orders'}
            >
              <ShoppingBag size={20} />
            </Link>
          )}

          <button
            type="button"
            className="mobile-header-icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? (isFr ? 'Passer en mode clair' : 'Switch to light mode') : (isFr ? 'Passer en mode sombre' : 'Switch to dark mode')}
            title={theme === 'dark' ? (isFr ? 'Mode clair' : 'Light mode') : (isFr ? 'Mode sombre' : 'Dark mode')}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <button
            type="button"
            className="mobile-lang-pill"
            onClick={toggleLocale}
            aria-label="Changer de langue"
          >
            {locale.toUpperCase()}
          </button>
        </div>
      </header>

      {/* Desktop Header (>=768px) */}
      <header className="desktop-header">
        <Link className="brand" to="/">
          <span>DRIPX</span>
          <b>+</b>
        </Link>

        {/* Search Bar in Desktop Header */}
        <form className="header-search-form" onSubmit={handleHeaderSearchSubmit}>
          <Search size={16} />
          <input
            value={headerSearch}
            onChange={(e) => setHeaderSearch(e.target.value)}
            placeholder={isFr ? 'Rechercher une pièce, un atelier…' : 'Search garments, workshops…'}
          />
        </form>

        <nav className="desktop-nav">
          <NavLink className={navClass} to="/shop">
            {isFr ? 'Boutique' : 'Shop'}
          </NavLink>
          <NavLink className={navClass} to="/vendors">
            {isFr ? 'Vendeurs' : 'Vendors'}
          </NavLink>
          {canManageVendor && (
            <NavLink className={navClass} to="/vendor/dashboard">
              {isFr ? 'Espace vendeur' : 'Vendor Portal'}
            </NavLink>
          )}
          {isAdmin && (
            <NavLink className={navClass} to="/admin">
              Admin
            </NavLink>
          )}
        </nav>

        <div className="header-actions">
          {/* Theme Toggle */}
          <button
            className="theme-toggle-btn"
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? (isFr ? 'Passer en mode clair' : 'Switch to light mode') : (isFr ? 'Passer en mode sombre' : 'Switch to dark mode')}
            title={theme === 'dark' ? (isFr ? 'Mode clair' : 'Light mode') : (isFr ? 'Mode sombre' : 'Dark mode')}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          {/* Language Toggle */}
          <button
            className="lang"
            type="button"
            aria-label="Changer de langue"
            onClick={toggleLocale}
          >
            <Globe2 size={14} />
            {locale.toUpperCase()}
          </button>

          {/* Account trigger / Auth Button */}
          {user ? (
            <div className="account-menu">
              <button
                className="account-trigger"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-expanded={menuOpen}
              >
                <span className="user-avatar">
                  {profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt="" />
                  ) : (
                    initials
                  )}
                </span>
                <span>{displayName}</span>
                <ChevronDown size={14} />
              </button>

              {menuOpen && (
                <div className="account-dropdown" onClick={() => setMenuOpen(false)}>
                  <Link to="/account">
                    <UserRound size={15} />
                    {isFr ? 'Mon Profil' : 'My Profile'}
                  </Link>
                  <Link to="/orders">
                    <ShoppingBag size={15} />
                    {isFr ? 'Mes Commandes' : 'My Orders'}
                  </Link>
                  {canManageVendor && (
                    <Link to="/vendor/dashboard">
                      <Store size={15} />
                      {isFr ? 'Espace Vendeur' : 'Vendor Dashboard'}
                    </Link>
                  )}
                  {isAdmin && (
                    <Link to="/admin">
                      <ShieldCheck size={15} />
                      Admin
                    </Link>
                  )}
                  <button
                    onClick={async () => {
                      await signOut();
                      navigate('/');
                    }}
                  >
                    <LogOut size={15} />
                    {isFr ? 'Déconnexion' : 'Log Out'}
                  </button>
                </div>
              )}
            </div>
          ) : !loading ? (
            <button
              className="auth-button"
              onClick={() => {
                setAuthDefaultMode('signin');
                setAuthIntentMsg('');
                setVendorPendingAfterAuth(false);
                setAuthOpen(true);
              }}
            >
              {isFr ? 'Connexion / S’inscrire' : 'Sign In / Register'}
            </button>
          ) : null}

          {/* Desktop CTA */}
          <button className="desktop-cta" onClick={startVendorFlow}>
            {canManageVendor
              ? isFr ? 'Mon espace vendeur' : 'My Workshop'
              : isFr ? 'Devenir vendeur' : 'Become a Seller'}
          </button>
        </div>
      </header>

      {/* Main Page Content */}
      <Outlet />

      {/* Footer */}
      <footer>
        <Link className="brand" to="/">
          <span>DRIPX</span>
          <b>+</b>
        </Link>
        <p>
          {isFr
            ? 'Mali · Confection masculine locale, contact direct et livraison dans tout le Mali.'
            : 'Mali · Local menswear craft, direct contact and delivery across Mali.'}
        </p>
        <div>
          <a href="#top">Instagram</a>
          <a href="#top">WhatsApp</a>
        </div>
      </footer>

      {/* Fixed Floating Glassmorphism Bottom Navigation Bar (5 Tabs Matching Sketch) */}
      <nav className="mobile-floating-bottom-bar" aria-label="Navigation mobile principale">
        {/* Tab 1: Home */}
        <Link className={`bottom-tab ${bottomClass('/')}`} to="/">
          <Home size={20} />
          <span>{isFr ? 'Accueil' : 'Home'}</span>
        </Link>

        {/* Tab 2: Search */}
        <Link className={`bottom-tab ${bottomClass('/shop')}`} to="/shop">
          <Search size={20} />
          <span>{isFr ? 'Recherche' : 'Search'}</span>
        </Link>

        {/* Tab 3: Center Elevated Action (+) */}
        <button
          type="button"
          className="bottom-tab-center-action"
          onClick={handleCenterActionClick}
          aria-label={canManageVendor ? (isFr ? 'Publier un article' : 'Add piece') : (isFr ? 'Devenir vendeur' : 'Become seller')}
        >
          <div className="center-plus-circle">
            <Plus size={22} />
          </div>
          <span>{canManageVendor ? (isFr ? 'Publier' : 'Add') : (isFr ? 'Vendre' : 'Sell')}</span>
        </button>

        {/* Tab 4: Orders */}
        <Link className={`bottom-tab ${bottomClass('/orders')}`} to="/orders">
          <ShoppingBag size={20} />
          <span>{isFr ? 'Commandes' : 'Orders'}</span>
        </Link>

        {/* Tab 5: Profile / Account */}
        <Link className={`bottom-tab ${bottomClass('/account')}`} to="/account">
          <UserRound size={20} />
          <span>{isFr ? 'Compte' : 'Profile'}</span>
        </Link>
      </nav>

      {/* Modals */}
      {authOpen && (
        <AuthModal
          defaultMode={authDefaultMode}
          intentMessage={authIntentMsg}
          onSuccess={handleAuthSuccess}
          onClose={() => {
            setAuthOpen(false);
            setVendorPendingAfterAuth(false);
          }}
        />
      )}

      {applicationOpen && user && (
        <VendorApplicationModal
          user={user}
          onApplied={() => {
            navigate('/vendor/dashboard');
          }}
          onClose={() => setApplicationOpen(false)}
        />
      )}

      {addProductOpen && (
        <AddProductModal
          onClose={() => setAddProductOpen(false)}
          onProductCreated={() => {
            navigate('/shop');
          }}
        />
      )}
    </>
  );
}