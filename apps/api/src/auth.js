import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { one } from './db.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const signToken = (user) => jwt.sign({ uid: user.id }, config.jwtSecret, { expiresIn: '30d' });

function readUser(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  try {
    const { uid } = jwt.verify(token, config.jwtSecret);
    const u = one('SELECT id, name, pseudo, phone, email, role, is_admin, status, created_at FROM users WHERE id = ?', uid);
    return u && u.status !== 'suspended' ? u : null;
  } catch {
    return null;
  }
}

/** Attache req.user si un jeton valide est présent (sans l'exiger). */
export function optionalAuth(req, _res, next) {
  req.user = readUser(req);
  next();
}

export function requireAuth(req, _res, next) {
  req.user = readUser(req);
  if (!req.user) return next(new HttpError(401, 'Connexion requise'));
  next();
}

export function requireAdmin(req, _res, next) {
  req.user = readUser(req);
  if (!req.user) return next(new HttpError(401, 'Connexion requise'));
  if (!req.user.is_admin) return next(new HttpError(403, "Accès réservé à l'administration"));
  next();
}

/** Limiteur simple en mémoire (ex. tentatives de connexion). */
export function rateLimit({ windowMs, max, key = (req) => req.ip, message = 'Trop de tentatives, réessayez plus tard' }) {
  const hits = new Map();
  return (req, _res, next) => {
    const now = Date.now();
    const k = key(req);
    const h = hits.get(k);
    if (!h || h.reset < now) hits.set(k, { n: 1, reset: now + windowMs });
    else if (++h.n > max) return next(new HttpError(429, message));
    if (hits.size > 10000) for (const [kk, v] of hits) if (v.reset < now) hits.delete(kk);
    next();
  };
}

/** Profil public : jamais de nom réel, téléphone ou email. */
export const publicProfile = (u) => (u ? { id: u.id, pseudo: u.pseudo, role: u.role, member_since: u.created_at } : null);

export function generatePseudo(role) {
  const prefix = { proprietaire: 'Proprio', demarcheur: 'Agent', artisan: 'Artisan', prestataire: 'Pro', vendeur: 'Vendeur' }[role] || 'Membre';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${prefix}-${code}`;
}
