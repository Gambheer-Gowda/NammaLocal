import { supabase } from '../config/supabase.js';

const BASE_URL = new URL('../../', import.meta.url);

export function resolvePage(relativePath) {
  return new URL(relativePath, BASE_URL).href;
}

export function getDashboardPath(role) {
  switch (role) {
    case 'admin':
      return 'admin/dashboard.html';
    case 'owner':
      return 'owner/dashboard.html';
    case 'customer':
    default:
      return 'customer/profile.html';
  }
}

async function fetchOrRecoverProfile(user) {
  if (!user) return { profile: null, error: null };

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, role')
    .eq('id', user.id)
    .maybeSingle();

  if (profile) {
    return { profile, error: null };
  }

  const meta = user.user_metadata || {};
  const safeRole = meta.role === 'owner' ? 'owner' : 'customer';
  const fallbackProfile = {
    id: user.id,
    full_name: meta.full_name || user.email?.split('@')[0] || 'User',
    email: user.email || '',
    phone: meta.phone || null,
    role: safeRole,
  };

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .upsert(fallbackProfile, { onConflict: 'id' })
    .select('id, full_name, email, phone, role')
    .maybeSingle();

  if (created) {
    return { profile: created, error: null };
  }

  return {
    profile: fallbackProfile,
    error: insertError || profileError || null,
  };
}

export async function getCurrentAuth() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData?.session) {
    return { session: null, user: null, profile: null, error: sessionError || null };
  }

  const user = sessionData.session.user;
  const { profile, error: profileError } = await fetchOrRecoverProfile(user);

  return {
    session: sessionData.session,
    user,
    profile,
    error: profileError,
  };
}

export async function registerUser({ fullName, email, phone, password, role }) {
  const safeRole = role === 'owner' ? 'owner' : 'customer';

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        phone: phone || null,
        role: safeRole,
      },
    },
  });

  if (error) {
    return { data: null, profile: null, error };
  }

  let profile = null;
  if (data.session && data.user) {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone, role')
      .eq('id', data.user.id)
      .single();
    profile = profileData || null;
  }

  return { data, profile, error: null };
}

export async function loginUser({ email, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { user: null, profile: null, error };
  }

  const { profile } = await fetchOrRecoverProfile(data.user);

  return {
    user: data.user,
    profile,
    error: null,
  };
}

export async function logoutUser() {
  await supabase.auth.signOut();
  window.location.href = resolvePage('login.html');
}

export function redirectByRole(role) {
  window.location.href = resolvePage(getDashboardPath(role));
}

export async function requireAuth(allowedRoles = []) {
  const auth = await getCurrentAuth();
  if (!auth.session) {
    window.location.href = resolvePage('login.html');
    return null;
  }

  if (!auth.profile) {
    return auth;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(auth.profile.role)) {
    redirectByRole(auth.profile.role);
    return null;
  }

  return auth;
}

export async function redirectIfAuthenticated() {
  const auth = await getCurrentAuth();
  if (auth.session && auth.profile?.role) {
    redirectByRole(auth.profile.role);
    return true;
  }
  return false;
}
