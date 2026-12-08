import { supabase } from '../config/supabase.js';

export async function getApplicationCounts() {
  const { data, error } = await supabase
    .from('businesses')
    .select('status');

  if (error) {
    return { counts: { total: 0, pending: 0, approved: 0, rejected: 0 }, error };
  }

  const counts = { total: data.length, pending: 0, approved: 0, rejected: 0 };
  for (const row of data) {
    if (row.status === 'pending') counts.pending += 1;
    else if (row.status === 'approved') counts.approved += 1;
    else if (row.status === 'rejected') counts.rejected += 1;
  }

  return { counts, error: null };
}

export async function getAllApplications(statusFilter = 'all') {
  let query = supabase
    .from('businesses')
    .select('*, categories(id, name), business_hours(*)')
    .order('created_at', { ascending: false });

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter);
  }

  const { data, error } = await query;
  return { data: data || [], error };
}

export async function approveBusiness(businessId) {
  const { data, error } = await supabase.rpc('approve_business', {
    business_id: businessId,
  });

  return { data, error };
}

export async function rejectBusiness(businessId, reason) {
  const { data, error } = await supabase.rpc('reject_business', {
    business_id: businessId,
    reason,
  });

  return { data, error };
}

export async function getUserCounts() {
  const { data, error } = await supabase
    .from('profiles')
    .select('role');

  if (error) {
    return { counts: { total: 0, customer: 0, owner: 0, admin: 0 }, error };
  }

  const counts = { total: data.length, customer: 0, owner: 0, admin: 0 };
  for (const row of data) {
    if (row.role === 'customer') counts.customer += 1;
    else if (row.role === 'owner') counts.owner += 1;
    else if (row.role === 'admin') counts.admin += 1;
  }

  return { counts, error: null };
}

export async function getAllUsers(roleFilter = 'all') {
  let query = supabase
    .from('profiles')
    .select('id, full_name, email, phone, role, created_at')
    .order('created_at', { ascending: false });

  if (roleFilter && roleFilter !== 'all') {
    query = query.eq('role', roleFilter);
  }

  const { data, error } = await query;
  return { data: data || [], error };
}

export async function updateUserProfile(userId, payload) {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: payload.full_name,
      phone: payload.phone || null,
    })
    .eq('id', userId)
    .select('id, full_name, email, phone, role, created_at')
    .single();

  return { data, error };
}

export async function deleteBusiness(businessId) {
  const { error } = await supabase
    .from('businesses')
    .delete()
    .eq('id', businessId);

  return { error };
}

export async function getAllCategories() {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('name', { ascending: true });

  return { data: data || [], error };
}

export async function createCategory(payload) {
  const { data, error } = await supabase
    .from('categories')
    .insert({
      name: payload.name,
      description: payload.description || null,
      is_active: payload.is_active !== false,
    })
    .select()
    .single();

  return { data, error };
}

export async function updateCategory(categoryId, payload) {
  const { data, error } = await supabase
    .from('categories')
    .update({
      name: payload.name,
      description: payload.description || null,
      is_active: Boolean(payload.is_active),
    })
    .eq('id', categoryId)
    .select()
    .single();

  return { data, error };
}

export async function deleteCategory(categoryId) {
  const { error } = await supabase
    .from('categories')
    .delete()
    .eq('id', categoryId);

  return { error };
}

export async function getAllReviews(visibilityFilter = 'all') {
  let query = supabase
    .from('reviews')
    .select('*, businesses(id, name, locality)')
    .order('created_at', { ascending: false });

  if (visibilityFilter === 'visible') {
    query = query.eq('is_hidden', false);
  } else if (visibilityFilter === 'hidden') {
    query = query.eq('is_hidden', true);
  }

  const { data, error } = await query;
  return { data: data || [], error };
}

export async function setReviewHidden(reviewId, isHidden) {
  const { data, error } = await supabase
    .from('reviews')
    .update({ is_hidden: isHidden })
    .eq('id', reviewId)
    .select()
    .single();

  return { data, error };
}
