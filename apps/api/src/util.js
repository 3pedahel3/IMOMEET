import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { HttpError } from './auth.js';
import { one } from './db.js';
import { config } from './config.js';

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.jpg';
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 60 * 1024 * 1024, files: 12 },
  fileFilter: (_req, file, cb) => {
    if (/^(image|video)\//.test(file.mimetype)) return cb(null, true);
    cb(new HttpError(400, 'Seules les images et vidéos sont acceptées'));
  },
});

/**
 * Adresse publique sous laquelle le client nous joint (localhost, IP du réseau local, tunnel, domaine).
 * PUBLIC_URL dans .env force une valeur fixe (recommandé en production derrière un domaine).
 */
export function origin(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  const host = req.get('x-forwarded-host') || req.get('host');
  return `${req.protocol}://${host}`;
}

/** Transforme un chemin /uploads/... en URL absolue (fonctionne aussi depuis le mobile sur le réseau local). */
export function absUrl(req, url) {
  if (!url) return url;
  if (/^https?:\/\//.test(url)) return url;
  return `${origin(req)}${url}`;
}

export const int = (v, def = null) => {
  if (v === undefined || v === null || v === '') return def;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : def;
};

export const bool = (v) => v === true || v === 1 || v === '1' || v === 'true' || v === 'on';

export function jsonArray(v) {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string' && v.trim()) {
    try {
      const p = JSON.parse(v);
      if (Array.isArray(p)) return p.map(String);
    } catch {
      return v.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

export function required(body, fields) {
  for (const f of fields) {
    if (body[f] === undefined || body[f] === null || String(body[f]).trim() === '') {
      throw new HttpError(400, `Champ obligatoire manquant : ${f}`);
    }
  }
}

export function oneOf(value, dict, field) {
  if (!Object.hasOwn(dict, value)) throw new HttpError(400, `Valeur invalide pour ${field}`);
  return value;
}

/** Infos sur l'objet auquel se rattache une conversation ou un paiement. */
export function getContext(type, id) {
  let row;
  if (type === 'listing') {
    row = one('SELECT id, owner_id, title, status, virtual_tour_url, virtual_tour_price FROM listings WHERE id = ?', id);
    if (row) return { ...row, ownerId: row.owner_id, contactFee: config.fees.contact_listing };
  } else if (type === 'product') {
    row = one('SELECT id, seller_id, title, status FROM products WHERE id = ?', id);
    if (row) return { ...row, ownerId: row.seller_id, contactFee: config.fees.contact_product };
  } else if (type === 'service') {
    row = one('SELECT id, provider_id, title, status FROM services WHERE id = ?', id);
    if (row) return { ...row, ownerId: row.provider_id, contactFee: config.fees.contact_service };
  } else {
    throw new HttpError(400, 'Type de contexte invalide');
  }
  throw new HttpError(404, 'Élément introuvable');
}
