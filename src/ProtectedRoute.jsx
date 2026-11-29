import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { Loader2 } from 'lucide-react';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, profile, loading, locale } = useAuth();
  const location = useLocation();
  const isFr = locale === 'fr';

  if (loading) {
    return (
      <main className="route-status">
        <p className="eyebrow">DRIPX+ · VÉRIFICATION</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Loader2 className="spin" size={24} />
          <h1>{isFr ? 'Chargement de votre session…' : 'Loading session…'}</h1>
        </div>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/" replace state={{ from: location.pathname, requireAuth: true }} />;
  }

  const userRole = profile?.role || 'buyer';
  if (!allowedRoles.includes(userRole)) {
    return <Navigate to="/" replace state={{ from: location.pathname, accessDenied: true }} />;
  }

  return children;
}