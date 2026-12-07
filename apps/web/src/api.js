// Client HTTP de l'API IMOMEET (les appels passent par le proxy Vite en développement)
const BASE = import.meta.env.VITE_API_URL || '';

export const getToken = () => localStorage.getItem('imomeet_token');
export const setToken = (t) => (t ? localStorage.setItem('imomeet_token', t) : localStorage.removeItem('imomeet_token'));

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}/api${path}`, { method, headers, body: payload });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || `Erreur ${res.status}`);
  return data;
}

export const qs = (params) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length)) return;
    s.set(k, Array.isArray(v) ? v.join(',') : String(v));
  });
  const str = s.toString();
  return str ? `?${str}` : '';
};

let metaPromise;
export const getMeta = () => (metaPromise ||= api('/meta'));

/** Lance un paiement et redirige vers la page de paiement (mobile money / carte). */
export async function startPayment(createPath, body = {}) {
  const next = window.location.pathname;
  const returnUrl = `${window.location.origin}/paiement/retour?next=${encodeURIComponent(next)}`;
  const p = await api(createPath, { method: 'POST', body: { ...body, return_url: returnUrl } });
  window.location.href = p.payment_url;
}
