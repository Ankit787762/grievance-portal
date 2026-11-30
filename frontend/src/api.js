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
    throw new Error(data?.error?.message || data?.message || data?.error || res.statusText);
  }
  return data?.data ?? data;
}

export async function download(path, filename) {
  try {
    const res = await fetch(BASE + path, { headers: { Authorization: 'Bearer ' + token.get() } });
    if (!res.ok) throw new Error('Download failed (' + res.status + ')');
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  } catch (e) { alert(e.message); }
}
