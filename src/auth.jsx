import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, supabaseConfigured } from './supabase';

const AuthContext = createContext(null);

const defaultProfile = {
  full_name: '',
  phone: '',
  role: 'buyer',
  avatar_url: null,
  preferred_locale: 'fr'
};

export async function ensureProfile(currentUser) {
  if (!supabase || !currentUser) return null;
  try {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (error) {
      console.error('Supabase Query Error (ensureProfile select):', error);
    }

    if (profile) {
      return profile;
    }

    // Profile lacks the record - insert immediately before executing any vendor or order queries
    const initialName =
      currentUser.user_metadata?.full_name ||
      currentUser.email?.split('@')[0] ||
      'Utilisateur';
    const initialPhone = currentUser.user_metadata?.phone || '';
    const newProfile = {
      id: currentUser.id,
      full_name: initialName,
      phone: initialPhone,
      role: 'buyer'
    };

    const { data: createdProfile, error: insertError } = await supabase
      .from('profiles')
      .insert([newProfile])
      .select()
      .maybeSingle();

    if (insertError) {
      console.error('Supabase Query Error (ensureProfile insert):', insertError);
      return newProfile;
    }

    return createdProfile || newProfile;
  } catch (e) {
    console.error('Supabase Query Error (ensureProfile catch):', e);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [locale, setLocale] = useState('fr');
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('dripx_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    try {
      const isDark = theme === 'dark';
      document.documentElement.classList.toggle('dark', isDark);
      localStorage.setItem('dripx_theme', theme);
    } catch (e) {
      console.warn('Theme sync warning:', e);
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const loadProfile = async (currentUser) => {
    if (!supabase || !currentUser) {
      setProfile(null);
      return;
    }

    try {
      const ensured = await ensureProfile(currentUser);
      if (ensured) {
        setProfile(ensured);
        if (ensured.preferred_locale) setLocale(ensured.preferred_locale);
      } else {
        setProfile({
          id: currentUser.id,
          full_name: currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'Utilisateur',
          phone: currentUser.user_metadata?.phone || '',
          role: 'buyer',
          preferred_locale: 'fr'
        });
      }
    } catch (e) {
      console.error('Supabase Query Error (loadProfile catch):', e);
      setProfile((prev) => prev || {
        ...defaultProfile,
        full_name: currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'Utilisateur'
      });
    }
  };

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    // 1. Check existing session on mount
    supabase.auth.getSession().then(async ({ data: { session: currentSession } }) => {
      setSession(currentSession);
      const currentUser = currentSession?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        // Optimistically populate profile from user_metadata
        setProfile({
          id: currentUser.id,
          full_name: currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'Client',
          phone: currentUser.user_metadata?.phone || '',
          role: currentUser.user_metadata?.role || 'buyer',
          preferred_locale: 'fr'
        });
        await loadProfile(currentUser);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    // 2. Subscribe to auth state changes for real-time reactivity
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      setSession(newSession);
      const currentUser = newSession?.user ?? null;
      setUser(currentUser);

      if (currentUser) {
        setProfile((prev) => prev || {
          id: currentUser.id,
          full_name: currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'Client',
          phone: currentUser.user_metadata?.phone || '',
          role: currentUser.user_metadata?.role || 'buyer',
          preferred_locale: 'fr'
        });
        await loadProfile(currentUser);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email, password) => {
    if (!supabase) return { error: { message: 'Supabase non configuré' } };
    const res = await supabase.auth.signInWithPassword({ email, password });
    if (res.data?.session) {
      setSession(res.data.session);
      setUser(res.data.user);
      setProfile({
        id: res.data.user.id,
        full_name: res.data.user.user_metadata?.full_name || res.data.user.email?.split('@')[0] || 'Client',
        phone: res.data.user.user_metadata?.phone || '',
        role: 'buyer',
        preferred_locale: 'fr'
      });
      await loadProfile(res.data.user);
    }
    return res;
  };

  const signUp = async (email, password, metadata = {}) => {
    if (!supabase) return { error: { message: 'Supabase non configuré' } };
    const { fullName, phone } = metadata;
    const res = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          phone: phone
        }
      }
    });
    if (res.data?.user) {
      if (res.data.session) {
        setSession(res.data.session);
        setUser(res.data.user);
      }
      const initial = {
        id: res.data.user.id,
        full_name: fullName || res.data.user.email?.split('@')[0] || 'Client',
        phone: phone || '',
        role: 'buyer',
        preferred_locale: 'fr'
      };
      setProfile(initial);
      await loadProfile(res.data.user);
    }
    return res;
  };

  const signOut = async () => {
    setUser(null);
    setProfile(null);
    setSession(null);
    if (!supabase) return { error: null };
    const res = await supabase.auth.signOut();
    return res;
  };

  const updateProfile = async (updates) => {
    if (!supabase || !user) return { error: null };
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select()
      .maybeSingle();

    if (error) {
      console.error('Supabase Query Error (updateProfile):', error);
    }

    if (!error && data) {
      setProfile(data);
    } else {
      setProfile((prev) => ({ ...prev, ...updates }));
    }
    return { data, error };
  };

  const setRole = (newRole) => {
    setProfile((prev) => ({ ...prev, role: newRole }));
  };

  const toggleLocale = () => {
    setLocale((prev) => (prev === 'fr' ? 'en' : 'fr'));
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        configured: supabaseConfigured,
        locale,
        setLocale,
        toggleLocale,
        theme,
        setTheme,
        toggleTheme,
        signIn,
        signUp,
        signOut,
        updateProfile,
        setRole,
        refreshProfile: () => loadProfile(user)
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);