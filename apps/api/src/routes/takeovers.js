import { Router } from 'express';
import crypto from 'node:crypto';
import { all, one, run, tx } from '../db.js';
import { HttpError, requireAuth, publicProfile } from '../auth.js';
import { config } from '../config.js';
import { createPayment } from '../payments.js';
import { TAKEOVER_STATUSES } from '../constants.js';
import { int, origin } from '../util.js';
import { notify } from '../notify.js';

/**
 * Reprise de logement (annonce de déménagement) :
 * demandee -> acceptee (sortant) -> approuvee (propriétaire via lien) -> caution_sequestree (paiement) -> finalisee (clés remises)
 */
export const router = Router();

const ACTIVE = "('demandee','acceptee','approuvee','caution_sequestree')";

function serialize(t, viewerId, req) {
  const listing = one('SELECT id, title, commune, quartier, price, deposit_amount, move_out_date FROM listings WHERE id = ?', t.listing_id);
  const out = {
    id: t.id,
    status: t.status,
    status_label: TAKEOVER_STATUSES[t.status],
    deposit_amount: t.deposit_amount,
    message: t.message,
    landlord_comment: t.landlord_comment,
    landlord_decided_at: t.landlord_decided_at,
    commission_amount: t.commission_amount,
    payout_amount: t.payout_amount,
    created_at: t.created_at,
    updated_at: t.updated_at,
    listing,
    role: viewerId === t.outgoing_id ? 'sortant' : 'entrant',
    applicant: publicProfile(one('SELECT * FROM users WHERE id = ?', t.applicant_id)),
    outgoing: publicProfile(one('SELECT * FROM users WHERE id = ?', t.outgoing_id)),
  };
  // Le locataire sortant transmet ce lien au propriétaire (SMS / WhatsApp) pour recueillir son accord
  if (viewerId === t.outgoing_id && t.landlord_token && t.status === 'acceptee') {
    out.landlord_link = `${req ? origin(req) : config.webPublicUrl}/accord/${t.landlord_token}`;
  }
  return out;
}

function systemMessage(t, text) {
  const conv = one("SELECT id FROM conversations WHERE context_type = 'listing' AND context_id = ? AND requester_id = ?", t.listing_id, t.applicant_id);
  if (!conv) return;
  run('INSERT INTO messages (conversation_id, sender_id, body, is_system) VALUES (?, ?, ?, 1)', conv.id, t.outgoing_id, text);
  run("UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?", conv.id);
}

function load(req) {
  const t = one('SELECT * FROM takeovers WHERE id = ?', int(req.params.id));
  if (!t || (t.applicant_id !== req.user.id && t.outgoing_id !== req.user.id)) throw new HttpError(404, 'Demande introuvable');
  return t;
}

function setStatus(t, status, extraSql = '', extraParams = []) {
  run(`UPDATE takeovers SET status = ?, updated_at = datetime('now') ${extraSql} WHERE id = ?`, status, ...extraParams, t.id);
  return one('SELECT * FROM takeovers WHERE id = ?', t.id);
}

// Demander la reprise d'un logement
router.post('/listing/:listingId', requireAuth, (req, res) => {
  const l = one('SELECT * FROM listings WHERE id = ?', int(req.params.listingId));
  if (!l || l.status !== 'active') throw new HttpError(404, 'Annonce indisponible');
  if (l.kind !== 'demenagement') throw new HttpError(400, 'La reprise ne concerne que les annonces de déménagement');
  if (l.owner_id === req.user.id) throw new HttpError(400, 'Vous ne pouvez pas reprendre votre propre logement');
  if (one(`SELECT 1 FROM takeovers WHERE listing_id = ? AND applicant_id = ? AND status IN ${ACTIVE}`, l.id, req.user.id)) {
    throw new HttpError(409, 'Vous avez déjà une demande en cours pour ce logement');
  }
  const t = tx(() => {
    const { lastInsertRowid } = run(
      'INSERT INTO takeovers (listing_id, applicant_id, outgoing_id, deposit_amount, message) VALUES (?, ?, ?, ?, ?)',
      l.id, req.user.id, l.owner_id, l.deposit_amount || 0, req.body?.message ? String(req.body.message).slice(0, 1000) : null,
    );
    // Ouvre la conversation anonyme si elle n'existe pas
    run('INSERT OR IGNORE INTO conversations (context_type, context_id, requester_id, owner_id) VALUES (?, ?, ?, ?)', 'listing', l.id, req.user.id, l.owner_id);
    const created = one('SELECT * FROM takeovers WHERE id = ?', Number(lastInsertRowid));
    notify(l.owner_id, { type: 'reprise', title: 'Nouvelle demande de reprise de votre logement', body: l.title, link: '/mon-espace#reprises' });
    systemMessage(created, 'Demande de reprise du logement envoyée. Le locataire sortant doit l\'accepter, puis le propriétaire doit donner son accord.');
    return created;
  });
  res.status(201).json(serialize(t, req.user.id, req));
});

router.get('/', requireAuth, (req, res) => {
  const rows = all('SELECT * FROM takeovers WHERE applicant_id = ? OR outgoing_id = ? ORDER BY updated_at DESC', req.user.id, req.user.id);
  res.json(rows.map((t) => serialize(t, req.user.id, req)));
});

router.get('/:id', requireAuth, (req, res) => res.json(serialize(load(req), req.user.id)));

// Le locataire sortant accepte : génère le lien d'accord propriétaire
router.post('/:id/accept', requireAuth, (req, res) => {
  let t = load(req);
  if (t.outgoing_id !== req.user.id) throw new HttpError(403, 'Réservé au locataire sortant');
  if (t.status !== 'demandee') throw new HttpError(409, 'Cette demande n\'est plus en attente');
  t = setStatus(t, 'acceptee', ', landlord_token = ?', [crypto.randomBytes(16).toString('hex')]);
  systemMessage(t, 'Le locataire sortant a accepté la reprise. En attente de l\'accord du propriétaire.');
  notify(t.applicant_id, { type: 'reprise', title: 'Le locataire sortant a accepté votre demande', body: 'En attente de l\'accord du propriétaire.', link: '/mon-espace#reprises' });
  res.json(serialize(t, req.user.id, req));
});

router.post('/:id/refuse', requireAuth, (req, res) => {
  let t = load(req);
  if (t.outgoing_id !== req.user.id) throw new HttpError(403, 'Réservé au locataire sortant');
  if (!['demandee', 'acceptee'].includes(t.status)) throw new HttpError(409, 'Action impossible à ce stade');
  t = setStatus(t, 'refusee');
  systemMessage(t, 'Le locataire sortant a décliné la demande de reprise.');
  notify(t.applicant_id, { type: 'reprise', title: 'Demande de reprise déclinée', link: '/mon-espace#reprises' });
  res.json(serialize(t, req.user.id, req));
});

router.post('/:id/cancel', requireAuth, (req, res) => {
  let t = load(req);
  if (t.applicant_id !== req.user.id) throw new HttpError(403, 'Réservé au demandeur');
  if (!['demandee', 'acceptee', 'approuvee'].includes(t.status)) throw new HttpError(409, 'Annulation impossible : la caution est déjà versée');
  t = setStatus(t, 'annulee');
  systemMessage(t, 'Le demandeur a annulé sa demande de reprise.');
  notify(t.outgoing_id, { type: 'reprise', title: 'Une demande de reprise a été annulée', link: '/mon-espace#reprises' });
  res.json(serialize(t, req.user.id, req));
});

// Le nouveau locataire verse la caution sur IMOMEET (séquestre)
router.post('/:id/pay', requireAuth, async (req, res) => {
  const t = load(req);
  if (t.applicant_id !== req.user.id) throw new HttpError(403, 'Réservé au nouveau locataire');
  if (t.status !== 'approuvee') throw new HttpError(409, 'Le propriétaire doit d\'abord approuver la reprise');
  if (!t.deposit_amount) throw new HttpError(400, 'Aucune caution n\'est définie pour ce logement');
  const p = await createPayment({
    user: one('SELECT * FROM users WHERE id = ?', req.user.id),
    purpose: 'caution',
    contextType: 'takeover',
    contextId: t.id,
    amount: t.deposit_amount,
    description: `Caution reprise logement ${t.listing_id}`,
    returnUrl: req.body?.return_url,
    origin: origin(req),
  });
  res.status(201).json({ payment_id: p.id, payment_url: p.payment_url, amount: p.amount, status: p.status });
});

// Le nouveau locataire confirme avoir reçu les clés : la caution est reversée au sortant
router.post('/:id/confirm-keys', requireAuth, (req, res) => {
  let t = load(req);
  if (t.applicant_id !== req.user.id) throw new HttpError(403, 'Réservé au nouveau locataire');
  if (t.status !== 'caution_sequestree') throw new HttpError(409, 'La caution n\'est pas encore versée');
  t = tx(() => {
    const updated = setStatus(t, 'finalisee', ", payout_status = 'pending'");
    run("UPDATE listings SET status = 'louee' WHERE id = ?", t.listing_id);
    run(`UPDATE takeovers SET status = 'annulee', updated_at = datetime('now') WHERE listing_id = ? AND id <> ? AND status IN ('demandee','acceptee','approuvee')`, t.listing_id, t.id);
    return updated;
  });
  notify(t.outgoing_id, { type: 'reprise', title: 'Remise des clés confirmée', body: `${t.payout_amount} FCFA vont vous être reversés.`, link: '/mon-espace#reprises' });
  systemMessage(t, `Remise des clés confirmée. ${t.payout_amount} FCFA de caution sont reversés au locataire sortant.`);
  res.json(serialize(t, req.user.id, req));
});

/* ---------- Espace propriétaire (sans compte, via lien sécurisé) ---------- */
export const landlordRouter = Router();

function byToken(token) {
  const t = one('SELECT * FROM takeovers WHERE landlord_token = ?', String(token));
  if (!t) throw new HttpError(404, 'Lien invalide ou expiré');
  return t;
}

landlordRouter.get('/:token', (req, res) => {
  const t = byToken(req.params.token);
  const l = one('SELECT title, commune, quartier, price, deposit_amount, landlord_name FROM listings WHERE id = ?', t.listing_id);
  // Le propriétaire doit connaître l'identité des deux locataires pour décider
  const outgoing = one('SELECT name, phone FROM users WHERE id = ?', t.outgoing_id);
  const applicant = one('SELECT name, phone FROM users WHERE id = ?', t.applicant_id);
  res.json({
    status: t.status,
    status_label: TAKEOVER_STATUSES[t.status],
    listing: l,
    outgoing_tenant: outgoing,
    new_tenant: applicant,
    deposit_amount: t.deposit_amount,
    can_decide: t.status === 'acceptee',
    landlord_comment: t.landlord_comment,
  });
});

landlordRouter.post('/:token/decision', (req, res) => {
  let t = byToken(req.params.token);
  if (t.status !== 'acceptee') throw new HttpError(409, 'Une décision a déjà été enregistrée');
  const approve = req.body?.approve === true || req.body?.approve === 'true';
  const comment = req.body?.comment ? String(req.body.comment).slice(0, 500) : null;
  run(
    `UPDATE takeovers SET status = ?, landlord_comment = ?, landlord_decided_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`,
    approve ? 'approuvee' : 'rejetee_proprietaire', comment, t.id,
  );
  t = one('SELECT * FROM takeovers WHERE id = ?', t.id);
  for (const uid of [t.applicant_id, t.outgoing_id]) {
    notify(uid, { type: 'reprise', title: approve ? 'Le propriétaire a approuvé la reprise' : 'Le propriétaire a refusé la reprise', body: comment, link: '/mon-espace#reprises' });
  }
  systemMessage(t, approve
    ? 'Le propriétaire a approuvé la reprise. Le nouveau locataire peut verser la caution en toute sécurité sur IMOMEET.'
    : 'Le propriétaire a refusé la reprise du logement.');
  res.json({ ok: true, status: t.status, status_label: TAKEOVER_STATUSES[t.status] });
});
