import { supabase } from '../config/supabase.js';

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const RECEIPT_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export function validateFile(file, allowedTypes = IMAGE_MIME_TYPES, maxSize = MAX_FILE_SIZE_BYTES) {
  if (!file) return { valid: false, reason: 'missing' };
  if (!allowedTypes.includes(file.type)) {
    return { valid: false, reason: 'type' };
  }
  if (file.size > maxSize) {
    return { valid: false, reason: 'size' };
  }
  return { valid: true, reason: null };
}

export function extractStoragePath(bucket, urlOrPath) {
  if (!urlOrPath) return null;
  if (!urlOrPath.startsWith('http://') && !urlOrPath.startsWith('https://')) {
    return urlOrPath.replace(/^\/+/, '');
  }
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = urlOrPath.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(urlOrPath.slice(idx + marker.length).split('?')[0]);
}

function buildOwnedPath(userId, file) {
  const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${userId}/${Date.now()}-${cleanName}`;
}

export async function uploadPublicImage(bucket, userId, file) {
  const check = validateFile(file, IMAGE_MIME_TYPES);
  if (!check.valid) {
    return { url: null, path: null, error: new Error(`INVALID_FILE_${check.reason.toUpperCase()}`) };
  }

  const filePath = buildOwnedPath(userId, file);
  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(filePath, file, { upsert: true });

  if (uploadError) {
    return { url: null, path: null, error: uploadError };
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return { url: data?.publicUrl || null, path: filePath, error: null };
}

export async function uploadPrivateReceipt(userId, file) {
  const check = validateFile(file, RECEIPT_MIME_TYPES);
  if (!check.valid) {
    return { path: null, error: new Error(`INVALID_FILE_${check.reason.toUpperCase()}`) };
  }

  const filePath = buildOwnedPath(userId, file);
  const { error: uploadError } = await supabase.storage
    .from('receipts')
    .upload(filePath, file, { upsert: true });

  if (uploadError) {
    return { path: null, error: uploadError };
  }

  return { path: filePath, error: null };
}

export async function getReceiptSignedUrl(urlOrPath, expiresIn = 300) {
  const path = extractStoragePath('receipts', urlOrPath);
  if (!path) return { signedUrl: null, error: new Error('INVALID_RECEIPT_PATH') };

  const { data, error } = await supabase.storage
    .from('receipts')
    .createSignedUrl(path, expiresIn);

  return { signedUrl: data?.signedUrl || null, error };
}

export async function deleteOwnedFile(bucket, userId, urlOrPath) {
  const path = extractStoragePath(bucket, urlOrPath);
  if (!path || !userId || !path.startsWith(`${userId}/`)) {
    return { error: null };
  }

  const { error } = await supabase.storage.from(bucket).remove([path]);
  return { error };
}
