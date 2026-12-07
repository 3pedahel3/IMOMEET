import { Router } from 'express';
import { all, one, run, tx } from '../db.js';
import { HttpError, requireAdmin } from '../auth.js';
import { config } from '../config.js';
import { saveFees } from '../settings.js';
import { notify } from '../notify.js';
import { USER_ROLES, TAKEOVER_STATUSES } from '../constants.js';
import { int, oneOf } from '../util.js';
import { REPORT_REASONS } from './community.js';

/** Espace d'administration : réservé aux comptes is_admin = 1. */
export const router = Router();
router.use(requireAdmin);

const log = (req, action, target, details) =>
  run('INSERT INTO admin_log (admin_id, action, target, details) VALUES (?, ?, ?, ?)', req.user.id, action, target, details ? JSON.stringify(details) : null);

const page = (q) => {
  const limit = Math.min(Math.max(int(q.limit, 50), 1), 200);
  return { limit, offset: (Math.max(int(q.page, 1), 1) - 1) * limit };
};

/* ---------------- Tableau de bord ---------------- */
router.get('/stats', (_req, res) => {
  const n = (sql, ...p) => one(sql, ...p).n;
  const revenueByPurpose = all("SELECT purpose, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'paid' GROUP BY purpose");
  const commission = n("SELECT COALESCE(SUM(commission_amount), 0) AS n FROM takeovers WHERE status IN ('caution_sequestree', 'finalisee')");
  const feesRevenue = revenueByPurpose.filter((r) => r.purpose !== 'caution').reduce((a, r) => a + r.total, 0);
  res.json({
    users: {
      total: n('SELECT COUNT(*) AS n FROM users'),
      suspended: n("SELECT COUNT(*) AS n FROM users WHERE status = 'suspended'"),
      new_7d: n("SELECT COUNT(*) AS n FROM users WHERE created_at >= datetime('now', '-7 days')"),
      by_role: all('SELECT role, COUNT(*) AS count FROM users GROUP BY role ORDER BY count DESC'),
    },
    listings: {
      active: n("SELECT COUNT(*) AS n FROM listings WHERE status = 'active'"),
      suspended: n("SELECT COUNT(*) AS n FROM listings WHERE status = 'suspendue'"),
      by_kind: all("SELECT kind, COUNT(*) AS count FROM listings WHERE status = 'active' GROUP BY kind"),
      by_commune: all("SELECT commune, COUNT(*) AS count FROM listings WHERE status = 'active' GROUP BY commune ORDER BY count DESC LIMIT 10"),
    },
    products: n("SELECT COUNT(*) AS n FROM products WHERE status = 'active'"),
    services: n("SELECT COUNT(*) AS n FROM services WHERE status = 'active'"),
    conversations: n('SELECT COUNT(*) AS n FROM conversations'),
    messages_masked: n('SELECT COUNT(*) AS n FROM messages WHERE masked = 1'),
    reports_open: n("SELECT COUNT(*) AS n FROM reports WHERE status = 'ouvert'"),
    revenue: {
      by_purpose: revenueByPurpose,
      fees_total: feesRevenue,
      caution_commission: commission,
      total: feesRevenue + commission,
      last_30_days: all(`SELECT date(paid_at) AS day, SUM(CASE WHEN purpose <> 'caution' THEN amount ELSE 0 END) AS total, COUNT(*) AS count
        FROM payments WHERE status = 'paid' AND paid_at >= datetime('now', '-30 days') GROUP BY date(paid_at) ORDER BY day`),
    },
    escrow: {
      held: n("SELECT COALESCE(SUM(deposit_amount), 0) AS n FROM takeovers WHERE status = 'caution_sequestree'"),
      payouts_pending: n("SELECT COALESCE(SUM(payout_amount), 0) AS n FROM takeovers WHERE payout_status = 'pending'"),
      payouts_pending_count: n("SELECT COUNT(*) AS n FROM takeovers WHERE payout_status = 'pending'"),
    },
    takeovers_active: n("SELECT COUNT(*) AS n FROM takeovers WHERE status IN ('demandee','acceptee','approuvee','caution_sequestree')"),
  });
});

/* ---------------- Membres ---------------- */
router.get('/users', (req, res) => {
  const q = req.query;
  const where = ['1=1'];
  const p = [];
  if (q.q) { where.push('(name LIKE ? OR pseudo LIKE ? OR phone LIKE ? OR email LIKE ?)'); const l = `%${q.q}%`; p.push(l, l, l, l); }
  if (q.status) { where.push('status = ?'); p.push(String(q.status)); }
  if (q.role) { where.push('role = ?'); p.push(String(q.role)); }
  const { limit, offset } = page(q);
  const total = one(`SELECT COUNT(*) AS n FROM users WHERE ${where.join(' AND ')}`, ...p).n;
  const items = all(`SELECT u.id, u.name, u.pseudo, u.phone, u.email, u.role, u.is_admin, u.status, u.created_at, u.last_login_at,
      (SELECT COUNT(*) FROM listings WHERE owner_id = u.id AND status <> 'archivee') AS listings,
      (SELECT COUNT(*) FROM reports r WHERE r.target_type = 'user' AND r.target_id = u.id) AS reports
    FROM users u WHERE ${where.join(' AND ')} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`, ...p, limit, offset);
  res.json({ total, items });
});

router.patch('/users/:id', (req, res) => {
  const u = one('SELECT * FROM users WHERE id = ?', int(req.params.id));
  if (!u) throw new HttpError(404, 'Membre introuvable');
  const b = req.body || {};
  if (u.id === req.user.id && (b.status === 'suspended' || b.is_admin === false)) throw new HttpError(400, 'Vous ne pouvez pas vous suspendre ou retirer vos propres droits');
  if (b.status !== undefined && !['active', 'suspended'].includes(b.status)) throw new HttpError(400, 'Statut invalide');
  if (b.role !== undefined) oneOf(b.role, USER_ROLES, 'role');
  run('UPDATE users SET status = COALESCE(?, status), role = COALESCE(?, role), is_admin = COALESCE(?, is_admin) WHERE id = ?',
    b.status ?? null, b.role ?? null, b.is_admin === undefined ? null : (b.is_admin ? 1 : 0), u.id);
  if (b.status === 'suspended') {
    // Les annonces d'un compte suspendu disparaissent de la recherche
    run("UPDATE listings SET status = 'suspendue', moderation_note = COALESCE(moderation_note, 'Compte suspendu') WHERE owner_id = ? AND status = 'active'", u.id);
    run("UPDATE products SET status = 'archivee' WHERE seller_id = ? AND status = 'active'", u.id);
    run("UPDATE services SET status = 'archivee' WHERE provider_id = ? AND status = 'active'", u.id);
  }
  log(req, 'user.update', `user:${u.id}`, b);
  res.json(one('SELECT id, name, pseudo, phone, email, role, is_admin, status, created_at, last_login_at FROM users WHERE id = ?', u.id));
});

/* ---------------- Annonces ---------------- */
router.get('/listings', (req, res) => {
  const q = req.query;
  const where = ['1=1'];
  const p = [];
  if (q.q) { where.push('(l.title LIKE ? OR l.commune LIKE ? OR l.quartier LIKE ? OR u.pseudo LIKE ?)'); const x = `%${q.q}%`; p.push(x, x, x, x); }
  if (q.status) { where.push('l.status = ?'); p.push(String(q.status)); }
  if (q.kind) { where.push('l.kind = ?'); p.push(String(q.kind)); }
  const { limit, offset } = page(q);
  const sqlWhere = where.join(' AND ');
  const total = one(`SELECT COUNT(*) AS n FROM listings l JOIN users u ON u.id = l.owner_id WHERE ${sqlWhere}`, ...p).n;
  const items = all(`SELECT l.id, l.title, l.kind, l.property_type, l.commune, l.quartier, l.price, l.status, l.featured, l.views, l.created_at, l.moderation_note,
      u.pseudo AS owner_pseudo, u.name AS owner_name, u.phone AS owner_phone,
      (SELECT COUNT(*) FROM reports r WHERE r.target_type = 'listing' AND r.target_id = l.id AND r.status = 'ouvert') AS open_reports
    FROM listings l JOIN users u ON u.id = l.owner_id WHERE ${sqlWhere} ORDER BY l.created_at DESC LIMIT ? OFFSET ?`, ...p, limit, offset);
  res.json({ total, items });
});

router.patch('/listings/:id', (req, res) => {
  const l = one('SELECT * FROM listings WHERE id = ?', int(req.params.id));
  if (!l) throw new HttpError(404, 'Annonce introuvable');
  const b = req.body || {};
  if (b.status !== undefined && !['active', 'reservee', 'louee', 'archivee', 'suspendue'].includes(b.status)) throw new HttpError(400, 'Statut invalide');
  run('UPDATE listings SET status = COALESCE(?, status), featured = COALESCE(?, featured), moderation_note = COALESCE(?, moderation_note) WHERE id = ?',
    b.status ?? null, b.featured === undefined ? null : (b.featured ? 1 : 0), b.moderation_note ?? null, l.id);
  if (b.status === 'suspendue' && l.status !== 'suspendue') {
    notify(l.owner_id, { type: 'moderation', title: 'Votre annonce a été suspendue par la modération', body: b.moderation_note || l.title, link: `/annonces/${l.id}` });
  }
  log(req, 'listing.update', `listing:${l.id}`, b);
  res.json(one('SELECT id, status, featured, moderation_note FROM listings WHERE id = ?', l.id));
});

/* ---------------- Matériaux et services (modération simple) ---------------- */
router.get('/market', (_req, res) => {
  res.json({
    products: all('SELECT p.id, p.title, p.category, p.price, p.unit, p.commune, p.status, p.created_at, u.pseudo AS seller FROM products p JOIN users u ON u.id = p.seller_id ORDER BY p.created_at DESC LIMIT 200'),
    services: all('SELECT s.id, s.title, s.trade, s.kind, s.available_now, s.status, s.created_at, u.pseudo AS provider FROM services s JOIN users u ON u.id = s.provider_id ORDER BY s.created_at DESC LIMIT 200'),
  });
});

router.patch('/market/:type/:id', (req, res) => {
  const table = { product: 'products', service: 'services' }[req.params.type];
  if (!table) throw new HttpError(400, 'Type invalide');
  const status = req.body?.status;
  if (!['active', 'archivee'].includes(status)) throw new HttpError(400, 'Statut invalide');
  run(`UPDATE ${table} SET status = ? WHERE id = ?`, status, int(req.params.id));
  log(req, `${req.params.type}.update`, `${req.params.type}:${req.params.id}`, { status });
  res.json({ ok: true });
});

/* ---------------- Signalements ---------------- */
function describeTarget(r) {
  switch (r.target_type) {
    case 'listing': return one('SELECT title AS label, status FROM listings WHERE id = ?', r.target_id);
    case 'product': return one('SELECT title AS label, status FROM products WHERE id = ?', r.target_id);
    case 'service': return one('SELECT title AS label, status FROM services WHERE id = ?', r.target_id);
    case 'user': return one("SELECT pseudo || ' (' || name || ')' AS label, status FROM users WHERE id = ?", r.target_id);
    case 'conversation': {
      const c = one('SELECT * FROM conversations WHERE id = ?', r.target_id);
      if (!c) return null;
      const msgs = all('SELECT m.body, m.masked, m.created_at, u.pseudo FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.conversation_id = ? AND m.is_system = 0 ORDER BY m.id DESC LIMIT 20', c.id);
      const other = one('SELECT pseudo FROM users WHERE id = ?', r.reporter_id === c.requester_id ? c.owner_id : c.requester_id);
      return { label: `Conversation avec ${other?.pseudo}`, user_id: r.reporter_id === c.requester_id ? c.owner_id : c.requester_id, messages: msgs.reverse() };
    }
    default: return null;
  }
}

router.get('/reports', (req, res) => {
  const status = req.query.status || 'ouvert';
  const rows = all(`SELECT r.*, u.pseudo AS reporter FROM reports r JOIN users u ON u.id = r.reporter_id
    WHERE (? = 'tous' OR r.status = ?) ORDER BY r.created_at DESC LIMIT 200`, status, status);
  res.json(rows.map((r) => ({ ...r, reason_label: REPORT_REASONS[r.reason], target: describeTarget(r) })));
});

router.patch('/reports/:id', (req, res) => {
  const r = one('SELECT * FROM reports WHERE id = ?', int(req.params.id));
  if (!r) throw new HttpError(404, 'Signalement introuvable');
  const { status, admin_note: note, action } = req.body || {};
  if (!['ouvert', 'traite', 'rejete'].includes(status)) throw new HttpError(400, 'Statut invalide');
  tx(() => {
    run("UPDATE reports SET status = ?, admin_note = ?, resolved_at = CASE WHEN ? = 'ouvert' THEN NULL ELSE datetime('now') END WHERE id = ?", status, note || null, status, r.id);
    // Actions rapides sur l'élément signalé
    if (action === 'suspend_target') {
      if (r.target_type === 'listing') run("UPDATE listings SET status = 'suspendue', moderation_note = ? WHERE id = ?", note || 'Suspendue suite à un signalement', r.target_id);
      if (r.target_type === 'product') run("UPDATE products SET status = 'archivee' WHERE id = ?", r.target_id);
      if (r.target_type === 'service') run("UPDATE services SET status = 'archivee' WHERE id = ?", r.target_id);
      const userId = r.target_type === 'user' ? r.target_id : r.target_type === 'conversation' ? describeTarget(r)?.user_id : null;
      if (userId) {
        run("UPDATE users SET status = 'suspended' WHERE id = ? AND is_admin = 0", userId);
        run("UPDATE listings SET status = 'suspendue' WHERE owner_id = ? AND status = 'active'", userId);
      }
    }
  });
  notify(r.reporter_id, { type: 'moderation', title: status === 'traite' ? 'Votre signalement a été traité' : status === 'rejete' ? 'Votre signalement a été examiné' : 'Signalement rouvert', body: note || null });
  log(req, 'report.update', `report:${r.id}`, { status, action });
  res.json({ ok: true });
});

/* ---------------- Reprises et cautions ---------------- */
router.get('/takeovers', (req, res) => {
  const q = req.query;
  const where = ['1=1'];
  const p = [];
  if (q.status) { where.push('t.status = ?'); p.push(String(q.status)); }
  if (q.payout) { where.push('t.payout_status = ?'); p.push(String(q.payout)); }
  const rows = all(`SELECT t.*, l.title AS listing_title, l.commune,
      a.pseudo AS applicant_pseudo, a.name AS applicant_name, a.phone AS applicant_phone,
      o.pseudo AS outgoing_pseudo, o.name AS outgoing_name, o.phone AS outgoing_phone,
      p.method AS payment_method, p.transaction_id
    FROM takeovers t JOIN listings l ON l.id = t.listing_id JOIN users a ON a.id = t.applicant_id JOIN users o ON o.id = t.outgoing_id
    LEFT JOIN payments p ON p.id = t.payment_id
    WHERE ${where.join(' AND ')} ORDER BY t.updated_at DESC LIMIT 200`, ...p);
  res.json(rows.map((t) => ({ ...t, landlord_token: undefined, status_label: TAKEOVER_STATUSES[t.status] })));
});

// Enregistre le reversement (mobile money / virement) de la caution au locataire sortant
router.post('/takeovers/:id/payout', (req, res) => {
  const t = one('SELECT * FROM takeovers WHERE id = ?', int(req.params.id));
  if (!t) throw new HttpError(404, 'Reprise introuvable');
  if (t.payout_status !== 'pending') throw new HttpError(409, 'Aucun reversement en attente pour cette reprise');
  const reference = String(req.body?.reference || '').trim();
  if (!reference) throw new HttpError(400, 'Indiquez la référence de la transaction de reversement');
  run("UPDATE takeovers SET payout_status = 'paid', payout_reference = ?, payout_at = datetime('now') WHERE id = ?", reference, t.id);
  notify(t.outgoing_id, { type: 'reprise', title: `Caution reversée : ${t.payout_amount.toLocaleString('fr-FR')} FCFA`, body: `Référence : ${reference}`, link: '/mon-espace#reprises' });
  log(req, 'takeover.payout', `takeover:${t.id}`, { reference });
  res.json({ ok: true });
});

// Remboursement du nouveau locataire si la reprise échoue alors que la caution est séquestrée
router.post('/takeovers/:id/refund', (req, res) => {
  const t = one('SELECT * FROM takeovers WHERE id = ?', int(req.params.id));
  if (!t) throw new HttpError(404, 'Reprise introuvable');
  if (t.status !== 'caution_sequestree') throw new HttpError(409, 'Seule une caution séquestrée peut être remboursée');
  const reference = String(req.body?.reference || '').trim();
  if (!reference) throw new HttpError(400, 'Indiquez la référence du remboursement');
  run("UPDATE takeovers SET status = 'annulee', payout_status = 'refunded', payout_reference = ?, payout_at = datetime('now'), updated_at = datetime('now') WHERE id = ?", reference, t.id);
  notify(t.applicant_id, { type: 'reprise', title: `Caution remboursée : ${t.deposit_amount.toLocaleString('fr-FR')} FCFA`, body: `Référence : ${reference}`, link: '/mon-espace#reprises' });
  notify(t.outgoing_id, { type: 'reprise', title: 'La reprise a été annulée par IMOMEET', link: '/mon-espace#reprises' });
  log(req, 'takeover.refund', `takeover:${t.id}`, { reference });
  res.json({ ok: true });
});

/* ---------------- Paiements ---------------- */
router.get('/payments', (req, res) => {
  const q = req.query;
  const where = ['1=1'];
  const p = [];
  if (q.status) { where.push('p.status = ?'); p.push(String(q.status)); }
  if (q.purpose) { where.push('p.purpose = ?'); p.push(String(q.purpose)); }
  const { limit, offset } = page(q);
  const total = one(`SELECT COUNT(*) AS n FROM payments p WHERE ${where.join(' AND ')}`, ...p).n;
  const items = all(`SELECT p.id, p.purpose, p.context_type, p.context_id, p.amount, p.status, p.method, p.provider, p.transaction_id, p.created_at, p.paid_at, u.pseudo, u.phone
    FROM payments p JOIN users u ON u.id = p.user_id WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT ? OFFSET ?`, ...p, limit, offset);
  res.json({ total, items });
});

/* ---------------- Tarifs ---------------- */
router.get('/settings', (_req, res) => res.json({ fees: config.fees, payment_provider: config.payment.provider }));

router.put('/settings', (req, res) => {
  let fees;
  try {
    fees = saveFees(req.body?.fees || {});
  } catch (e) {
    throw new HttpError(400, e.message);
  }
  log(req, 'settings.update', 'fees', req.body?.fees);
  res.json({ fees });
});

/* ---------------- Journal ---------------- */
router.get('/logs', (_req, res) => {
  res.json(all('SELECT a.id, a.action, a.target, a.details, a.created_at, u.pseudo AS admin FROM admin_log a JOIN users u ON u.id = a.admin_id ORDER BY a.id DESC LIMIT 200'));
});
