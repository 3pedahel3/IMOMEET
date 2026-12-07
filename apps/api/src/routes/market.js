import { Router } from 'express';
import { all, one, run } from '../db.js';
import { HttpError, optionalAuth, requireAuth, publicProfile } from '../auth.js';
import { config } from '../config.js';
import { hasUnlock } from '../payments.js';
import { PRODUCT_CATEGORIES, SERVICE_TRADES, WEEK_DAYS, ZONES } from '../constants.js';
import { upload, absUrl, int, bool, jsonArray, required, oneOf } from '../util.js';

/* ======================= Matériaux de construction ======================= */
export const productsRouter = Router();

const serializeProduct = (req, p) => ({
  ...p,
  delivery: !!p.delivery,
  photo_url: absUrl(req, p.photo_url),
  seller: publicProfile(one('SELECT * FROM users WHERE id = ?', p.seller_id)),
  seller_id: undefined,
  is_owner: req.user?.id === p.seller_id,
  contact_fee: config.fees.contact_product,
  contact_unlocked: req.user?.id === p.seller_id || hasUnlock(req.user?.id, 'product', p.id, 'contact'),
});

productsRouter.get('/', optionalAuth, (req, res) => {
  const q = req.query;
  const where = ["status = 'active'"];
  const params = [];
  if (q.q) { where.push('(title LIKE ? OR description LIKE ?)'); params.push(`%${q.q}%`, `%${q.q}%`); }
  if (q.category) { where.push('category = ?'); params.push(String(q.category)); }
  if (q.commune) { where.push('commune = ?'); params.push(String(q.commune)); }
  if (q.condition) { where.push('condition = ?'); params.push(String(q.condition)); }
  if (int(q.max_price) !== null) { where.push('price <= ?'); params.push(int(q.max_price)); }
  if (bool(q.mine) && req.user) { where[0] = "status <> 'archivee'"; where.push('seller_id = ?'); params.push(req.user.id); }
  const rows = all(`SELECT * FROM products WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 100`, ...params);
  res.json(rows.map((p) => serializeProduct(req, p)));
});

productsRouter.get('/:id', optionalAuth, (req, res) => {
  const p = one('SELECT * FROM products WHERE id = ?', int(req.params.id));
  if (!p) throw new HttpError(404, 'Article introuvable');
  res.json(serializeProduct(req, p));
});

productsRouter.post('/', requireAuth, upload.single('photo'), (req, res) => {
  const b = req.body || {};
  required(b, ['title', 'category', 'price', 'commune']);
  oneOf(b.category, PRODUCT_CATEGORIES, 'category');
  if (!ZONES[b.commune]) throw new HttpError(400, 'Commune inconnue');
  const price = int(b.price);
  if (price === null || price < 0) throw new HttpError(400, 'Prix invalide');
  const { lastInsertRowid } = run(
    `INSERT INTO products (seller_id, title, description, category, price, unit, stock, condition, commune, photo_url, delivery)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    req.user.id, String(b.title).trim(), b.description || '', b.category, price, b.unit || 'unité', int(b.stock),
    b.condition === 'occasion' ? 'occasion' : 'neuf', b.commune, req.file ? `/uploads/${req.file.filename}` : null, bool(b.delivery) ? 1 : 0,
  );
  res.status(201).json(serializeProduct(req, one('SELECT * FROM products WHERE id = ?', Number(lastInsertRowid))));
});

productsRouter.patch('/:id', requireAuth, (req, res) => {
  const p = one('SELECT * FROM products WHERE id = ?', int(req.params.id));
  if (!p || p.seller_id !== req.user.id) throw new HttpError(404, 'Article introuvable');
  const b = req.body || {};
  if (b.status && !['active', 'vendu', 'archivee'].includes(b.status)) throw new HttpError(400, 'Statut invalide');
  run(
    'UPDATE products SET price = COALESCE(?, price), stock = COALESCE(?, stock), status = COALESCE(?, status), description = COALESCE(?, description) WHERE id = ?',
    int(b.price), int(b.stock), b.status ?? null, b.description ?? null, p.id,
  );
  res.json(serializeProduct(req, one('SELECT * FROM products WHERE id = ?', p.id)));
});

productsRouter.get('/:id/contact', requireAuth, (req, res) => {
  const p = one('SELECT * FROM products WHERE id = ?', int(req.params.id));
  if (!p) throw new HttpError(404, 'Article introuvable');
  if (p.seller_id !== req.user.id && !hasUnlock(req.user.id, 'product', p.id, 'contact')) throw new HttpError(402, 'Contact non débloqué');
  res.json(one('SELECT name, phone, email FROM users WHERE id = ?', p.seller_id));
});

/* ================= Artisans & prestataires (disponibilités) ================= */
export const servicesRouter = Router();

const TODAY_CODE = () => ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'][new Date().getDay()];

function serializeService(req, s) {
  const days = JSON.parse(s.days || '[]');
  const pausedUntil = s.unavailable_until && s.unavailable_until >= new Date().toISOString().slice(0, 10) ? s.unavailable_until : null;
  return {
    ...s,
    provider_id: undefined,
    communes: JSON.parse(s.communes || '[]'),
    days,
    available_now: !!s.available_now && !pausedUntil,
    works_today: days.includes(TODAY_CODE()),
    unavailable_until: pausedUntil,
    photo_url: absUrl(req, s.photo_url),
    provider: publicProfile(one('SELECT * FROM users WHERE id = ?', s.provider_id)),
    is_owner: req.user?.id === s.provider_id,
    contact_fee: config.fees.contact_service,
    contact_unlocked: req.user?.id === s.provider_id || hasUnlock(req.user?.id, 'service', s.id, 'contact'),
  };
}

servicesRouter.get('/', optionalAuth, (req, res) => {
  const q = req.query;
  const where = ["status = 'active'"];
  const params = [];
  if (q.q) { where.push('(title LIKE ? OR description LIKE ?)'); params.push(`%${q.q}%`, `%${q.q}%`); }
  if (q.kind) { where.push('kind = ?'); params.push(String(q.kind)); }
  if (q.trade) { where.push('trade = ?'); params.push(String(q.trade)); }
  if (q.commune) { where.push('EXISTS (SELECT 1 FROM json_each(communes) WHERE value = ?)'); params.push(String(q.commune)); }
  if (q.day) { where.push('EXISTS (SELECT 1 FROM json_each(days) WHERE value = ?)'); params.push(String(q.day)); }
  if (bool(q.available)) where.push("available_now = 1 AND (unavailable_until IS NULL OR unavailable_until < date('now'))");
  if (bool(q.mine) && req.user) { where[0] = "status <> 'archivee'"; where.push('provider_id = ?'); params.push(req.user.id); }
  const rows = all(`SELECT * FROM services WHERE ${where.join(' AND ')} ORDER BY available_now DESC, created_at DESC LIMIT 100`, ...params);
  res.json(rows.map((s) => serializeService(req, s)));
});

servicesRouter.get('/:id', optionalAuth, (req, res) => {
  const s = one('SELECT * FROM services WHERE id = ?', int(req.params.id));
  if (!s) throw new HttpError(404, 'Service introuvable');
  res.json(serializeService(req, s));
});

function readAvailability(b) {
  const days = b.days !== undefined ? jsonArray(b.days).filter((d) => WEEK_DAYS[d]) : undefined;
  const time = (v) => (v && /^\d{2}:\d{2}$/.test(v) ? v : null);
  return {
    days: days ? JSON.stringify(days) : undefined,
    hours_from: b.hours_from !== undefined ? time(b.hours_from) : undefined,
    hours_to: b.hours_to !== undefined ? time(b.hours_to) : undefined,
    available_now: b.available_now !== undefined ? (bool(b.available_now) ? 1 : 0) : undefined,
    unavailable_until: b.unavailable_until !== undefined ? (b.unavailable_until || null) : undefined,
  };
}

servicesRouter.post('/', requireAuth, upload.single('photo'), (req, res) => {
  const b = req.body || {};
  required(b, ['trade', 'title']);
  oneOf(b.trade, SERVICE_TRADES, 'trade');
  const communes = jsonArray(b.communes).filter((c) => ZONES[c]);
  if (!communes.length) throw new HttpError(400, 'Indiquez au moins une commune d\'intervention');
  const a = readAvailability(b);
  const { lastInsertRowid } = run(
    `INSERT INTO services (provider_id, kind, trade, title, description, communes, price_from, days, hours_from, hours_to, available_now, experience_years, photo_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    req.user.id, b.kind === 'prestataire' ? 'prestataire' : 'artisan', b.trade, String(b.title).trim(), b.description || '',
    JSON.stringify(communes), int(b.price_from), a.days ?? '[]', a.hours_from ?? null, a.hours_to ?? null, a.available_now ?? 1,
    int(b.experience_years), req.file ? `/uploads/${req.file.filename}` : null,
  );
  res.status(201).json(serializeService(req, one('SELECT * FROM services WHERE id = ?', Number(lastInsertRowid))));
});

// Mise à jour rapide des disponibilités par l'artisan
servicesRouter.patch('/:id', requireAuth, (req, res) => {
  const s = one('SELECT * FROM services WHERE id = ?', int(req.params.id));
  if (!s || s.provider_id !== req.user.id) throw new HttpError(404, 'Service introuvable');
  const b = req.body || {};
  const data = readAvailability(b);
  if (b.price_from !== undefined) data.price_from = int(b.price_from);
  if (b.description !== undefined) data.description = String(b.description);
  if (b.status !== undefined) {
    if (!['active', 'archivee'].includes(b.status)) throw new HttpError(400, 'Statut invalide');
    data.status = b.status;
  }
  if (b.communes !== undefined) data.communes = JSON.stringify(jsonArray(b.communes).filter((c) => ZONES[c]));
  const cols = Object.keys(data).filter((k) => data[k] !== undefined);
  if (cols.length) run(`UPDATE services SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => data[c]), s.id);
  res.json(serializeService(req, one('SELECT * FROM services WHERE id = ?', s.id)));
});

servicesRouter.get('/:id/contact', requireAuth, (req, res) => {
  const s = one('SELECT * FROM services WHERE id = ?', int(req.params.id));
  if (!s) throw new HttpError(404, 'Service introuvable');
  if (s.provider_id !== req.user.id && !hasUnlock(req.user.id, 'service', s.id, 'contact')) throw new HttpError(402, 'Contact non débloqué');
  res.json(one('SELECT name, phone, email FROM users WHERE id = ?', s.provider_id));
});
