import { supabase } from '../config/supabase.js';

export async function getActiveCategories() {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name')
    .eq('is_active', true)
    .order('name', { ascending: true });

  return { data: data || [], error };
}

export async function getOwnerBusiness(ownerId) {
  const { data, error } = await supabase
    .from('businesses')
    .select('*, categories(id, name), business_hours(*)')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return { data, error };
}

export async function uploadBusinessImage(userId, file) {
  if (!file) return { url: null, error: null };

  const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${userId}/${Date.now()}-${cleanName}`;

  const { error: uploadError } = await supabase.storage
    .from('business-images')
    .upload(filePath, file, { upsert: true });

  if (uploadError) {
    return { url: null, error: uploadError };
  }

  const { data } = supabase.storage
    .from('business-images')
    .getPublicUrl(filePath);

  return { url: data?.publicUrl || null, error: null };
}

function isMissingVerificationColumn(err) {
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('geo_tag_photo_url') || msg.includes('license_photo_url') || msg.includes('is_temporarily_closed');
}

function stripVerificationColumns(payload) {
  const { geo_tag_photo_url, license_photo_url, is_temporarily_closed, ...rest } = payload;
  return rest;
}

export async function createBusinessWithHours({ ownerId, payload, hours }) {
  const { data: existing, error: checkError } = await getOwnerBusiness(ownerId);
  if (checkError) {
    return { data: null, error: checkError };
  }
  if (existing) {
    return { data: null, error: new Error('DUPLICATE_BUSINESS') };
  }

  let { data: business, error: insertError } = await supabase
    .from('businesses')
    .insert({
      owner_id: ownerId,
      ...payload,
      status: 'pending',
      rejection_reason: null,
    })
    .select()
    .single();

  if (insertError && isMissingVerificationColumn(insertError)) {
    ({ data: business, error: insertError } = await supabase
      .from('businesses')
      .insert({
        owner_id: ownerId,
        ...stripVerificationColumns(payload),
        status: 'pending',
        rejection_reason: null,
      })
      .select()
      .single());
  }

  if (insertError) {
    return { data: null, error: insertError };
  }

  const hoursRows = hours.map((h) => ({
    business_id: business.id,
    day: h.day,
    opens_at: h.is_closed ? null : h.opens_at,
    closes_at: h.is_closed ? null : h.closes_at,
    is_closed: h.is_closed,
  }));

  const { error: hoursError } = await supabase
    .from('business_hours')
    .upsert(hoursRows, { onConflict: 'business_id,day' });

  if (hoursError) {
    return { data: business, error: hoursError };
  }

  return { data: business, error: null };
}

export async function updateBusinessWithHours({ businessId, payload, hours }) {
  let { data: business, error: updateError } = await supabase
    .from('businesses')
    .update(payload)
    .eq('id', businessId)
    .select()
    .single();

  if (updateError && isMissingVerificationColumn(updateError)) {
    ({ data: business, error: updateError } = await supabase
      .from('businesses')
      .update(stripVerificationColumns(payload))
      .eq('id', businessId)
      .select()
      .single());
  }

  if (updateError) {
    return { data: null, error: updateError };
  }

  const hoursRows = hours.map((h) => ({
    business_id: businessId,
    day: h.day,
    opens_at: h.is_closed ? null : h.opens_at,
    closes_at: h.is_closed ? null : h.closes_at,
    is_closed: h.is_closed,
  }));

  const { error: hoursError } = await supabase
    .from('business_hours')
    .upsert(hoursRows, { onConflict: 'business_id,day' });

  if (hoursError) {
    return { data: business, error: hoursError };
  }

  return { data: business, error: null };
}

export async function resubmitBusiness(businessId) {
  const { data, error } = await supabase.rpc('resubmit_business', {
    business_id: businessId,
  });

  return { data, error };
}

export async function setShopTemporaryClosed(businessId, isClosed) {
  const { data, error } = await supabase
    .from('businesses')
    .update({ is_temporarily_closed: Boolean(isClosed) })
    .eq('id', businessId)
    .select()
    .single();

  return { data, error };
}

export async function activateSponsorship({ businessId, plan, currentUntil }) {
  const days = plan === 'monthly' ? 30 : 7;
  const baseMs = Math.max(Date.now(), currentUntil ? new Date(currentUntil).getTime() : 0);
  const sponsoredUntil = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from('businesses')
    .update({
      sponsored_until: sponsoredUntil,
      sponsorship_plan: plan === 'monthly' ? 'monthly' : 'weekly',
    })
    .eq('id', businessId)
    .select()
    .single();

  return { data, error };
}
