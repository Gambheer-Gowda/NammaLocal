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
