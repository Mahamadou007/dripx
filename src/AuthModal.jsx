import React, { useState } from 'react';
import { X, Mail, Lock, UserRound, Phone, CheckCircle, AlertCircle, ArrowRight, Loader2, Store } from 'lucide-react';
import { useAuth } from './auth';

export default function AuthModal({ onClose, defaultMode = 'signin', onSuccess, intentMessage = '' }) {
  const { configured, signIn, signUp, locale } = useAuth();
  const [mode, setMode] = useState(defaultMode);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: ''
  });
  const [status, setStatus] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  const isFr = locale === 'fr';

  const update = (e) => {
    setForm((v) => ({ ...v, [e.target.name]: e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!configured) {
      setStatus({
        type: 'error',
        text: isFr
          ? 'Supabase est connecté à l’environnement DripX+.'
          : 'Supabase is connected to the DripX+ environment.'
      });
    }

    setBusy(true);
    setStatus({ type: '', text: '' });

    try {
      if (mode === 'signin') {
        const result = await signIn(form.email, form.password);
        if (result?.error) {
          setStatus({ type: 'error', text: result.error.message });
        } else {
          if (onSuccess) {
            onSuccess(result.data?.user);
          }
          onClose();
        }
      } else {
        if (!form.name.trim()) {
          setStatus({
            type: 'error',
            text: isFr ? 'Veuillez saisir votre nom complet.' : 'Please enter your full name.'
          });
          setBusy(false);
          return;
        }

        const result = await signUp(form.email, form.password, {
          fullName: form.name.trim(),
          phone: form.phone.trim()
        });

        if (result?.error) {
          setStatus({ type: 'error', text: result.error.message });
        } else {
          setStatus({
            type: 'success',
            text: isFr
              ? 'Compte créé avec succès !'
              : 'Account created successfully!'
          });
          setTimeout(() => {
            if (onSuccess) {
              onSuccess(result.data?.user);
            }
            onClose();
          }, 800);
        }
      }
    } catch (err) {
      setStatus({ type: 'error', text: err.message || 'Une erreur est survenue.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay auth-overlay" onClick={onClose}>
      <section className="auth-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Fermer">
          <X size={18} />
        </button>

        <p className="eyebrow">DRIPX+ · KAYES</p>
        <h2>
          {mode === 'signin'
            ? isFr ? 'Bienvenue.' : 'Welcome back.'
            : isFr ? 'Créer un compte.' : 'Create your account.'}
        </h2>

        {intentMessage ? (
          <div className="auth-intent-banner">
            <Store size={15} />
            <span>{intentMessage}</span>
          </div>
        ) : (
          <p className="auth-intro">
            {mode === 'signin'
              ? isFr
                ? 'Connectez-vous pour suivre vos demandes et accéder à votre espace.'
                : 'Sign in to track your order requests and access your space.'
              : isFr
                ? 'Rejoignez la place de marché locale des créateurs et acheteurs de Kayes.'
                : 'Join the local marketplace for menswear creators and buyers in Kayes.'}
          </p>
        )}

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === 'signin' ? 'selected' : ''}
            onClick={() => {
              setMode('signin');
              setStatus({ type: '', text: '' });
            }}
          >
            {isFr ? 'Connexion' : 'Sign In'}
          </button>
          <button
            type="button"
            className={mode === 'signup' ? 'selected' : ''}
            onClick={() => {
              setMode('signup');
              setStatus({ type: '', text: '' });
            }}
          >
            {isFr ? 'S’inscrire' : 'Sign Up'}
          </button>
        </div>

        <form onSubmit={submit}>
          {mode === 'signup' && (
            <>
              <label>
                <UserRound size={16} />
                <input
                  name="name"
                  value={form.name}
                  onChange={update}
                  placeholder={isFr ? 'Nom complet (ex: Amadou Traoré)' : 'Full name'}
                  required
                />
              </label>

              <label>
                <Phone size={16} />
                <input
                  name="phone"
                  value={form.phone}
                  onChange={update}
                  placeholder={isFr ? 'Téléphone WhatsApp (ex: 223 70 00 00 00)' : 'WhatsApp phone'}
                  required
                />
              </label>
            </>
          )}

          <label>
            <Mail size={16} />
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={update}
              placeholder={isFr ? 'Adresse email' : 'Email address'}
              required
            />
          </label>

          <label>
            <Lock size={16} />
            <input
              type="password"
              name="password"
              value={form.password}
              onChange={update}
              placeholder={isFr ? 'Mot de passe (6 caractères min)' : 'Password (min 6 chars)'}
              minLength={6}
              required
            />
          </label>

          {status.text && (
            <div className={`auth-status-box ${status.type}`}>
              {status.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle size={15} />}
              <span>{status.text}</span>
            </div>
          )}

          <button className="primary full" type="submit" disabled={busy}>
            {busy ? (
              <>
                <Loader2 size={16} className="spin" />
                {isFr ? 'Traitement en cours…' : 'Processing…'}
              </>
            ) : mode === 'signin' ? (
              <>
                {isFr ? 'Se connecter' : 'Sign In'}
                <ArrowRight size={16} />
              </>
            ) : (
              <>
                {isFr ? 'Créer mon compte' : 'Create Account'}
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}