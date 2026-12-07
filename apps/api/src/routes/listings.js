import { Router } from 'express';
import { all, one, run, tx } from '../db.js';
import { HttpError, optionalAuth, requireAuth, publicProfile } from '../auth.js';
import { config } from '../config.js';
import { hasUnlock } from '../payments.js';
import { LISTING_KINDS, PROPERTY_TYPES, FEATURES, ZONES } from '../constants.js';
import { upload, absUrl, int, bool, jsonArray, required, oneOf } from '../util.js';

export const router = Router();

const SORTS = {
  recent: 'l.featured DESC, l.created_at DESC',
  prix_asc: 'l.price ASC',
  prix_desc: 'l.price DESC',
  demenagement_proche: "COALESCE(l.move_out_date, '9999') ASC",
};

/** Sérialise une annonce. Les données privées (bailleur, visite) ne sortent que si autorisées. */
export function serializeListing(req, l, { full = false } = {}) {
  const viewerId = req.user?.id;
  const isOwner = viewerId === l.owner_id;
  const photos = all('SELECT url FROM listing_photos WHERE listing_id = ? ORDER BY position, id', l.id).map((p) => absUrl(req, p.url));
  const out = {
    id: l.id,
    kind: l.kind,
    title: l.title,
    property_type: l.property_type,
    commune: l.commune,
    quartier: l.quartier,
    price: l.price,
    deposit_months: l.deposit_months,
    deposit_amount: l.deposit_amount,
    advance_months: l.advance_months,
    agency_fee: l.agency_fee,
    bedrooms: l.bedrooms,
    bathrooms: l.bathrooms,
    surface: l.surface,
    furnished: !!l.furnished,
    features: JSON.parse(l.features || '[]'),
    move_out_date: l.move_out_date,
    available_from: l.available_from,
    status: l.status,
    featured: !!l.featured,
    views: l.views,
    created_at: l.created_at,
    photos,
    cover: photos[0] || null,
    has_virtual_tour: !!l.virtual_tour_url,
    virtual_tour_price: l.virtual_tour_url ? (l.virtual_tour_price || config.fees.virtual_tour_default) : null,
    is_owner: isOwner,
  };
  if (full) {
    const owner = one('SELECT id, pseudo, role, created_at FROM users WHERE id = ?', l.owner_id);
    out.description = l.description;
    out.owner = publicProfile(owner);
    out.contact_fee = config.fees.contact_listing;
    out.contact_unlocked = isOwner || hasUnlock(viewerId, 'listing', l.id, 'contact');
    out.virtual_tour_unlocked = !!l.virtual_tour_url && (isOwner || hasUnlock(viewerId, 'listing', l.id, 'virtual_tour'));
    if (out.virtual_tour_unlocked) out.virtual_tour_url = absUrl(req, l.virtual_tour_url);
    out.is_favorite = !!viewerId && !!one('SELECT 1 FROM favorites WHERE user_id = ? AND listing_id = ?', viewerId, l.id);
    if (isOwner) {
      out.moderation_note = l.moderation_note;
      out.landlord_name = l.landlord_name;
      out.landlord_phone = l.landlord_phone;
    }
    if (viewerId && !isOwner && l.kind === 'demenagement') {
      out.my_takeover = one(
        "SELECT id, status FROM takeovers WHERE listing_id = ? AND applicant_id = ? AND status NOT IN ('annulee','refusee','rejetee_proprietaire') ORDER BY id DESC",
        l.id, viewerId,
      ) || null;
    }
  }
  return out;
}

router.get('/', optionalAuth, (req, res) => {
  const q = req.query;
  const where = ["l.status = 'active'"];
  const params = [];
  if (q.q) {
    where.push('(l.title LIKE ? OR l.description LIKE ? OR l.quartier LIKE ? OR l.commune LIKE ?)');
    const like = `%${q.q}%`;
    params.push(like, like, like, like);
  }
  for (const [key, col] of [['kind', 'l.kind'], ['property_type', 'l.property_type'], ['commune', 'l.commune'], ['quartier', 'l.quartier']]) {
    if (q[key]) {
      const values = String(q[key]).split(',').filter(Boolean);
      where.push(`${col} IN (${values.map(() => '?').join(',')})`);
      params.push(...values);
    }
  }
  if (int(q.min_price) !== null) { where.push('l.price >= ?'); params.push(int(q.min_price)); }
  if (int(q.max_price) !== null) { where.push('l.price <= ?'); params.push(int(q.max_price)); }
  if (int(q.bedrooms) !== null) { where.push('l.bedrooms >= ?'); params.push(int(q.bedrooms)); }
  if (q.furnished !== undefined && q.furnished !== '') { where.push('l.furnished = ?'); params.push(bool(q.furnished) ? 1 : 0); }
  if (bool(q.virtual_tour)) where.push("COALESCE(l.virtual_tour_url, '') <> ''");
  if (q.move_out_before) { where.push('l.move_out_date <= ?'); params.push(String(q.move_out_before)); }
  for (const f of jsonArray(q.features)) {
    where.push('EXISTS (SELECT 1 FROM json_each(l.features) WHERE value = ?)');
    params.push(f);
  }
  const sort = SORTS[q.sort] || SORTS.recent;
  const limit = Math.min(Math.max(int(q.limit, 20), 1), 50);
  const page = Math.max(int(q.page, 1), 1);
  const whereSql = where.join(' AND ');
  const total = one(`SELECT COUNT(*) AS n FROM listings l WHERE ${whereSql}`, ...params).n;
  const rows = all(`SELECT * FROM listings l WHERE ${whereSql} ORDER BY ${sort} LIMIT ? OFFSET ?`, ...params, limit, (page - 1) * limit);
  res.json({ total, page, pages: Math.ceil(total / limit), items: rows.map((l) => serializeListing(req, l)) });
});

/** Statistiques par commune (pour la page d'accueil et la catégorisation). */
router.get('/stats/communes', (_req, res) => {
  res.json(all("SELECT commune, COUNT(*) AS count, MIN(price) AS min_price FROM listings WHERE status = 'active' GROUP BY commune ORDER BY count DESC"));
});

router.get('/:id', optionalAuth, (req, res) => {
  const l = one('SELECT * FROM listings WHERE id = ?', int(req.params.id));
  if (!l || (['archivee', 'suspendue'].includes(l.status) && l.owner_id !== req.user?.id && !req.user?.is_admin)) throw new HttpError(404, 'Annonce introuvable');
  if (l.owner_id !== req.user?.id) run('UPDATE listings SET views = views + 1 WHERE id = ?', l.id);
  res.json(serializeListing(req, l, { full: true }));
});

/** Coordonnées de l'annonceur : uniquement après paiement du déblocage. */
router.get('/:id/contact', requireAuth, (req, res) => {
  const l = one('SELECT * FROM listings WHERE id = ?', int(req.params.id));
  if (!l) throw new HttpError(404, 'Annonce introuvable');
  if (l.owner_id !== req.user.id && !hasUnlock(req.user.id, 'listing', l.id, 'contact')) {
    throw new HttpError(402, `Débloquez le contact (${config.fees.contact_listing} FCFA) pour voir les coordonnées`);
  }
  const u = one('SELECT name, phone, email, role FROM users WHERE id = ?', l.owner_id);
  res.json({ name: u.name, phone: u.phone, email: u.email, role: u.role });
});

function readListingBody(b, partial = false) {
  if (!partial) required(b, ['kind', 'title', 'property_type', 'commune', 'price']);
  const out = {};
  if (b.kind !== undefined) out.kind = oneOf(b.kind, LISTING_KINDS, 'kind');
  if (b.property_type !== undefined) out.property_type = oneOf(b.property_type, PROPERTY_TYPES, 'property_type');
  if (b.commune !== undefined) {
    if (!ZONES[b.commune]) throw new HttpError(400, 'Commune inconnue');
    out.commune = b.commune;
  }
  for (const k of ['title', 'description', 'quartier', 'move_out_date', 'available_from', 'landlord_name', 'landlord_phone', 'virtual_tour_url']) {
    if (b[k] !== undefined) out[k] = b[k] === '' ? null : String(b[k]).trim();
  }
  for (const k of ['price', 'deposit_months', 'deposit_amount', 'advance_months', 'agency_fee', 'bedrooms', 'bathrooms', 'surface', 'virtual_tour_price']) {
    if (b[k] !== undefined) {
      out[k] = int(b[k]);
      if (out[k] !== null && out[k] < 0) throw new HttpError(400, `Valeur négative interdite : ${k}`);
    }
  }
  if (b.furnished !== undefined) out.furnished = bool(b.furnished) ? 1 : 0;
  if (b.features !== undefined) out.features = JSON.stringify(jsonArray(b.features).filter((f) => FEATURES[f]));
  if (out.price === null && !partial) throw new HttpError(400, 'Prix invalide');
  if (out.description === null) out.description = '';
  if (out.quartier === null) out.quartier = '';
  if (out.kind === 'demenagement' && !partial && !out.move_out_date) throw new HttpError(400, 'Indiquez la date prévue de déménagement');
  // Caution calculée si non fournie
  if (out.deposit_amount == null && out.deposit_months && out.price) out.deposit_amount = out.deposit_months * out.price;
  return out;
}

function savePhotos(listingId, files) {
  if (!files?.length) return;
  const start = one('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM listing_photos WHERE listing_id = ?', listingId).p;
  files.forEach((f, i) => {
    if (f.mimetype.startsWith('image/')) run('INSERT INTO listing_photos (listing_id, url, position) VALUES (?, ?, ?)', listingId, `/uploads/${f.filename}`, start + i);
  });
}

const listingUpload = upload.fields([{ name: 'photos', maxCount: 10 }, { name: 'virtual_tour_file', maxCount: 1 }]);

router.post('/', requireAuth, listingUpload, (req, res) => {
  const data = readListingBody(req.body || {});
  const tour = req.files?.virtual_tour_file?.[0];
  if (tour) data.virtual_tour_url = `/uploads/${tour.filename}`;
  const id = tx(() => {
    const cols = Object.keys(data);
    const { lastInsertRowid } = run(
      `INSERT INTO listings (owner_id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`,
      req.user.id, ...cols.map((c) => data[c]),
    );
    savePhotos(Number(lastInsertRowid), req.files?.photos);
    return Number(lastInsertRowid);
  });
  res.status(201).json(serializeListing(req, one('SELECT * FROM listings WHERE id = ?', id), { full: true }));
});

function ownListing(req) {
  const l = one('SELECT * FROM listings WHERE id = ?', int(req.params.id));
  if (!l) throw new HttpError(404, 'Annonce introuvable');
  if (l.owner_id !== req.user.id && !req.user.is_admin) throw new HttpError(403, 'Action réservée à l\'annonceur');
  return l;
}

router.patch('/:id', requireAuth, listingUpload, (req, res) => {
  const l = ownListing(req);
  const data = readListingBody(req.body || {}, true);
  if (req.body?.status) {
    if (!['active', 'reservee', 'louee', 'archivee'].includes(req.body.status)) throw new HttpError(400, 'Statut invalide');
    if (l.status === 'suspendue' && !req.user.is_admin) throw new HttpError(403, 'Annonce suspendue par la modération : contactez l’assistance');
    data.status = req.body.status;
  }
  const tour = req.files?.virtual_tour_file?.[0];
  if (tour) data.virtual_tour_url = `/uploads/${tour.filename}`;
  const cols = Object.keys(data);
  if (cols.length) run(`UPDATE listings SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => data[c]), l.id);
  savePhotos(l.id, req.files?.photos);
  res.json(serializeListing(req, one('SELECT * FROM listings WHERE id = ?', l.id), { full: true }));
});

router.delete('/:id', requireAuth, (req, res) => {
  const l = ownListing(req);
  run("UPDATE listings SET status = 'archivee' WHERE id = ?", l.id);
  res.json({ ok: true });
});

router.post('/:id/favorite', requireAuth, (req, res) => {
  const id = int(req.params.id);
  if (!one('SELECT 1 FROM listings WHERE id = ?', id)) throw new HttpError(404, 'Annonce introuvable');
  run('INSERT OR IGNORE INTO favorites (user_id, listing_id) VALUES (?, ?)', req.user.id, id);
  res.json({ ok: true, is_favorite: true });
});

router.delete('/:id/favorite', requireAuth, (req, res) => {
  run('DELETE FROM favorites WHERE user_id = ? AND listing_id = ?', req.user.id, int(req.params.id));
  res.json({ ok: true, is_favorite: false });
});
