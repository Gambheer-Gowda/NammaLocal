// Replace this with your Render backend URL after deploying server.py (e.g. 'https://nammalocal-api.onrender.com')
export const RENDER_BACKEND_URL = '';

export function apiUrl(path) {
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (isLocal || !RENDER_BACKEND_URL) {
    return path;
  }
  return `${RENDER_BACKEND_URL.replace(/\/$/, '')}${path}`;
}
