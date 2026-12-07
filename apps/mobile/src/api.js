import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/**
 * URL de l'API :
 *  - EXPO_PUBLIC_API_URL si défini (ex. http://192.168.1.20:4000 ou https://api.imomeet.ci)
 *  - sinon, l'adresse IP de l'ordinateur qui fait tourner Expo, port 4000
 */
function resolveBase() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:4000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';
}
export const API_BASE = resolveBase();

const KEY = 'imomeet_token';
let memoryToken = null;
export async function getToken() {
  if (memoryToken) return memoryToken;
  if (Platform.OS === 'web') return (memoryToken = globalThis.localStorage?.getItem(KEY) || null);
  memoryToken = await SecureStore.getItemAsync(KEY);
  return memoryToken;
}
export async function setToken(t) {
  memoryToken = t;
  if (Platform.OS === 'web') return t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY);
  if (t) await SecureStore.setItemAsync(KEY, t);
  else await SecureStore.deleteItemAsync(KEY);
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const token = await getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, { method, headers, body: payload });
  } catch {
    throw new Error(`Serveur injoignable (${API_BASE}). Vérifiez que l'API tourne et que le téléphone est sur le même Wi-Fi.`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Erreur ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const qs = (params) => {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)
    .map(([k, v]) => `${k}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : v)}`);
  return parts.length ? `?${parts.join('&')}` : '';
};

let metaPromise;
export const getMeta = () => (metaPromise ||= api('/meta').catch((e) => { metaPromise = null; throw e; }));

/**
 * Ouvre la page de paiement (mobile money / carte) puis attend le résultat.
 * Retourne le paiement mis à jour (status : paid | pending | failed).
 */
export async function payAndWait(createPath, body = {}) {
  const returnUrl = Linking.createURL('paiement');
  const p = await api(createPath, { method: 'POST', body: { ...body, return_url: returnUrl } });
  const id = p.payment_id || p.id;
  await WebBrowser.openAuthSessionAsync(p.payment_url, returnUrl);
  for (let i = 0; i < 5; i++) {
    const r = await api(`/payments/${id}`);
    if (r.status !== 'pending') return r;
    await new Promise((ok) => setTimeout(ok, 2000));
  }
  return api(`/payments/${id}`);
}
