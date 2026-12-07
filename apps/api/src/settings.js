import bcrypt from 'bcryptjs';
import { all, one, run } from './db.js';
import { config } from './config.js';

const FEE_KEYS = Object.keys(config.fees);

/** Applique les tarifs modifiés depuis l'administration (table settings) par-dessus le .env. */
export function loadSettings() {
  for (const { key, value } of all('SELECT key, value FROM settings')) {
    const k = key.replace(/^fees\./, '');
    if (key.startsWith('fees.') && FEE_KEYS.includes(k) && Number.isFinite(Number(value))) config.fees[k] = Number(value);
  }
}

export function saveFees(fees) {
  for (const k of FEE_KEYS) {
    if (fees[k] === undefined) continue;
    const v = Number(fees[k]);
    if (!Number.isFinite(v) || v < 0 || (k === 'caution_commission_percent' && v > 50)) throw new Error(`Valeur invalide pour ${k}`);
    run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', `fees.${k}`, String(Math.round(v)));
  }
  loadSettings();
  return config.fees;
}

/**
 * Crée (ou promeut) le compte administrateur défini dans .env :
 * ADMIN_PHONE et ADMIN_PASSWORD. Le mot de passe n'est appliqué qu'à la création.
 */
export function ensureAdmin() {
  const phone = process.env.ADMIN_PHONE;
  const password = process.env.ADMIN_PASSWORD;
  if (!phone || !password) return null;
  let p = String(phone).replace(/[^\d+]/g, '');
  if (!p.startsWith('+')) p = `+225${p}`;
  const existing = one('SELECT id, is_admin FROM users WHERE phone = ?', p);
  if (existing) {
    if (!existing.is_admin) run("UPDATE users SET is_admin = 1, status = 'active' WHERE id = ?", existing.id);
    return existing.id;
  }
  const r = run(
    "INSERT INTO users (name, pseudo, phone, password_hash, role, is_admin) VALUES (?, ?, ?, ?, 'particulier', 1)",
    process.env.ADMIN_NAME || 'Administrateur IMOMEET', 'Admin-IMOMEET', p, bcrypt.hashSync(password, 10),
  );
  console.log(`Compte administrateur créé (${p}).`);
  return Number(r.lastInsertRowid);
}
