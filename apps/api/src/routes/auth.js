import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { one, run } from '../db.js';
import { HttpError, signToken, requireAuth, generatePseudo, rateLimit } from '../auth.js';
import { required, oneOf } from '../util.js';
import { USER_ROLES } from '../constants.js';

export const router = Router();

export function normalizePhone(phone) {
  let p = String(phone || '').replace(/[^\d+]/g, '');
  if (p.startsWith('00')) p = `+${p.slice(2)}`;
  if (!p.startsWith('+')) p = `+225${p}`;
  if (!/^\+\d{8,15}$/.test(p)) throw new HttpError(400, 'Numéro de téléphone invalide');
  return p;
}

const me = (id) => one('SELECT id, name, pseudo, phone, email, role, is_admin, status, created_at FROM users WHERE id = ?', id);
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Trop de tentatives. Patientez 15 minutes.' });

router.post('/register', limiter, (req, res) => {
  const b = req.body || {};
  required(b, ['name', 'phone', 'password']);
  if (String(b.password).length < 6) throw new HttpError(400, 'Le mot de passe doit contenir au moins 6 caractères');
  const role = oneOf(b.role || 'particulier', USER_ROLES, 'role');
  const phone = normalizePhone(b.phone);
  if (one('SELECT 1 FROM users WHERE phone = ?', phone)) throw new HttpError(409, 'Ce numéro est déjà inscrit');
  let pseudo;
  do pseudo = generatePseudo(role); while (one('SELECT 1 FROM users WHERE pseudo = ?', pseudo));
  const { lastInsertRowid } = run(
    'INSERT INTO users (name, pseudo, phone, email, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)',
    String(b.name).trim(), pseudo, phone, b.email ? String(b.email).trim() : null, bcrypt.hashSync(String(b.password), 10), role,
  );
  const user = me(Number(lastInsertRowid));
  res.status(201).json({ token: signToken(user), user });
});

router.post('/login', limiter, (req, res) => {
  const b = req.body || {};
  required(b, ['phone', 'password']);
  const row = one('SELECT * FROM users WHERE phone = ?', normalizePhone(b.phone));
  if (!row || !bcrypt.compareSync(String(b.password), row.password_hash)) {
    throw new HttpError(401, 'Téléphone ou mot de passe incorrect');
  }
  if (row.status === 'suspended') throw new HttpError(403, "Ce compte est suspendu. Contactez l'assistance IMOMEET.");
  run("UPDATE users SET last_login_at = datetime('now') WHERE id = ?", row.id);
  const user = me(row.id);
  res.json({ token: signToken(user), user });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

router.patch('/me', requireAuth, (req, res) => {
  const b = req.body || {};
  if (b.role) oneOf(b.role, USER_ROLES, 'role');
  run(
    'UPDATE users SET name = COALESCE(?, name), email = COALESCE(?, email), role = COALESCE(?, role) WHERE id = ?',
    b.name ?? null, b.email ?? null, b.role ?? null, req.user.id,
  );
  res.json({ user: me(req.user.id) });
});
