// Render backend URL for production API calls
export const RENDER_BACKEND_URL = 'https://nammalocal.onrender.com';

export function apiUrl(path) {
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (isLocal || !RENDER_BACKEND_URL) {
    return path;
  }
  return `${RENDER_BACKEND_URL.replace(/\/$/, '')}${path}`;
}
