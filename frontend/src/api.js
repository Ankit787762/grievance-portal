const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const token = {
  get: () => localStorage.getItem('gp_token'),
  set: (v) => (v ? localStorage.setItem('gp_token', v) : localStorage.removeItem('gp_token')),
};
export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  if (token.get()) headers.Authorization = 'Bearer ' + token.get();
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth')) { token.set(null); window.location.href = '/login'; }
    const error = new Error(data?.error?.message || data?.message || data?.error || res.statusText);
    error.status = res.status;
    throw error;
  }
  return data?.data ?? data;
}

export async function fileBlob(path) {
  const headers = {};
  if (token.get()) headers.Authorization = 'Bearer ' + token.get();
  const res = await fetch(BASE + path, { headers });
  if (!res.ok) {
    if (res.status === 401) { token.set(null); window.location.href = '/login'; }
    const data = await res.json().catch(() => null);
    const error = new Error(data?.error?.message || data?.message || data?.error || `File request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return res.blob();
}

export async function download(path, filename) {
  try {
    const url = URL.createObjectURL(await fileBlob(path));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) { alert(e.message); }
}
