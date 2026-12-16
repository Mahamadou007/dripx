import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserRound,
  Mail,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Store,
  LogOut,
  ArrowRight,
  ChevronRight,
  Loader2,
  Sun,
  Moon
} from 'lucide-react';
import { useAuth } from '../auth';
import AuthModal from '../AuthModal';
import VendorApplicationModal from '../VendorApplicationModal';

export default function Account() {
  const { user, profile, loading, signOut, locale, theme, toggleTheme } = useAuth();
  const navigate = useNavigate();
  const isFr = locale === 'fr';

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('signin');
  const [applicationOpen, setApplicationOpen] = useState(false);

  const role = profile?.role || user?.user_metadata?.role || 'buyer';
  const canManageVendor = role === 'vendor' || role === 'admin';
  const isAdmin = role === 'admin';

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')?.[0] ||
    (isFr ? 'Client DripX+' : 'DripX+ Member');
  const initials = (displayName || 'DX').slice(0, 2).toUpperCase();
  const phoneDisplay = profile?.phone || user?.user_metadata?.phone || '';

  if (loading) {
    return (
      <main className="page">
        <section className="catalog" style={{ textAlign: 'center', padding: '70px 5.5vw' }}>
          <div className="loading-state">
            <Loader2 className="spin" size={28} />
            <span>{isFr ? 'Chargement de votre compte…' : 'Loading your account…'}</span>
          </div>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="page">
        <section className="page-title">
          <p className="eyebrow">DRIPX+ · {isFr ? 'MON COMPTE' : 'MY ACCOUNT'}</p>
          <h1>
            {isFr ? 'ESPACE' : 'YOUR'}
            <br />
            <em>{isFr ? 'MEMBRE.' : 'ACCOUNT.'}</em>
          </h1>
          <p>
            {isFr
              ? 'Connectez-vous ou créez un compte pour suivre vos commandes, payer par Mobile Money et contacter vos vendeurs.'
              : 'Sign in or create an account to track your orders, pay via Mobile Money, and message sellers.'}
          </p>
        </section>

        <section className="catalog" style={{ textAlign: 'center', padding: '54px 5.5vw' }}>
          <div className="empty-catalog">
            <UserRound size={48} />
            <h3>{isFr ? 'Connexion / Inscription' : 'Sign In / Register'}</h3>
            <p>
              {isFr
                ? 'Accédez à votre profil personnel et à votre historique DripX+.'
                : 'Access your personal profile and DripX+ order history.'}
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setAuthMode('signin');
                  setAuthOpen(true);
                }}
              >
                {isFr ? 'Se connecter' : 'Sign In'}
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthOpen(true);
                }}
              >
                {isFr ? 'Créer un compte' : 'Create Account'}
              </button>
            </div>
          </div>
        </section>

        {authOpen && (
          <AuthModal
            defaultMode={authMode}
            onClose={() => setAuthOpen(false)}
          />
        )}
      </main>
    );
  }

  return (
    <main className="page">
      <section className="page-title">
        <p className="eyebrow">DRIPX+ · {isFr ? 'PROFIL UTILISATEUR' : 'USER PROFILE'}</p>
        <h1>
          {isFr ? 'MON' : 'MY'}
          <br />
          <em>{isFr ? 'COMPTE.' : 'PROFILE.'}</em>
        </h1>
        <p>
          {isFr
            ? 'Gérez vos informations personnelles, vos commandes et votre accès atelier au Mali.'
            : 'Manage your personal information, order history, and workshop access across Mali.'}
        </p>
      </section>

      <section className="catalog account-container">
        <div className="account-grid">
          <article className="account-card">
            <div className="account-card-header">
              <div className="user-avatar-large">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt={displayName} style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} />
                ) : (
                  initials
                )}
              </div>
              <div>
                <h2>{displayName}</h2>
                <span className={`role-badge role-${role}`}>
                  <ShieldCheck size={11} />
                  {role === 'admin'
                    ? 'Admin'
                    : role === 'vendor'
                    ? (isFr ? 'Vendeur / Atelier' : 'Vendor / Workshop')
                    : (isFr ? 'Acheteur' : 'Buyer')}
                </span>
              </div>
            </div>

            <div className="account-details-list">
              <div className="account-detail-item">
                <Mail size={16} />
                <div>
                  <label>{isFr ? 'Adresse email' : 'Email address'}</label>
                  <p>{user.email || '—'}</p>
                </div>
              </div>

              <div className="account-detail-item">
                <Phone size={16} />
                <div>
                  <label>{isFr ? 'Téléphone / WhatsApp' : 'Phone / WhatsApp'}</label>
                  <p>{phoneDisplay || (isFr ? 'Non renseigné' : 'Not provided')}</p>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '24px' }}>
              <button
                type="button"
                className="secondary-btn"
                onClick={toggleTheme}
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                {theme === 'dark' ? (isFr ? 'Mode clair' : 'Light mode') : (isFr ? 'Mode sombre' : 'Dark mode')}
              </button>

              <button
                type="button"
                className="delete-order-btn"
                onClick={async () => {
                  await signOut();
                  navigate('/');
                }}
              >
                <LogOut size={15} />
                {isFr ? 'Déconnexion' : 'Log Out'}
              </button>
            </div>
          </article>

          <article className="account-card">
            <p className="eyebrow">{isFr ? 'RACCOURCIS' : 'QUICK LINKS'}</p>
            <h2 style={{ margin: '0 0 6px', fontSize: '20px' }}>
              {isFr ? 'Votre activité DripX+' : 'Your DripX+ activity'}
            </h2>

            <div className="account-nav-links">
              <Link className="account-nav-item" to="/orders">
                <ShoppingBag size={18} />
                <div>
                  <strong>{isFr ? 'Mes Commandes & Paiements' : 'My Orders & Payments'}</strong>
                  <span>{isFr ? 'Suivre vos demandes et payer via SasPay Mobile Money' : 'Track orders and pay via SasPay Mobile Money'}</span>
                </div>
                <ChevronRight size={16} />
              </Link>

              {canManageVendor ? (
                <Link className="account-nav-item highlight-vendor" to="/vendor/dashboard">
                  <Store size={18} />
                  <div>
                    <strong>{isFr ? 'Mon Espace Vendeur' : 'My Vendor Dashboard'}</strong>
                    <span>{isFr ? 'Gérer vos créations, stocks et commandes reçues' : 'Manage pieces, inventory and incoming orders'}</span>
                  </div>
                  <ChevronRight size={16} />
                </Link>
              ) : (
                <button
                  type="button"
                  className="account-nav-item vendor-apply-card"
                  style={{ width: '100%', textAlign: 'left' }}
                  onClick={() => setApplicationOpen(true)}
                >
                  <Store size={18} />
                  <div>
                    <strong>{isFr ? 'Devenir Vendeur sur DripX+' : 'Become a Seller on DripX+'}</strong>
                    <span>{isFr ? 'Ouvrez votre atelier et vendez partout au Mali' : 'Open your workshop and sell across Mali'}</span>
                  </div>
                  <ChevronRight size={16} />
                </button>
              )}

              {isAdmin && (
                <Link className="account-nav-item highlight-admin" to="/admin">
                  <ShieldCheck size={18} />
                  <div>
                    <strong>{isFr ? 'Administration DripX+' : 'DripX+ Admin Panel'}</strong>
                    <span>{isFr ? 'Approuver les ateliers et superviser les commandes' : 'Approve workshops and monitor orders'}</span>
                  </div>
                  <ChevronRight size={16} />
                </Link>
              )}
            </div>
          </article>
        </div>
      </section>

      {applicationOpen && user && (
        <VendorApplicationModal
          user={user}
          onApplied={() => navigate('/vendor/dashboard')}
          onClose={() => setApplicationOpen(false)}
        />
      )}
    </main>
  );
}
