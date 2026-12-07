import { Router } from 'express';
import { all, one } from '../db.js';
import { HttpError, requireAuth } from '../auth.js';
import { config } from '../config.js';
import { createPayment, refreshPayment, markPaid, hasUnlock } from '../payments.js';
import { PAYMENT_METHODS } from '../constants.js';
import { getContext, int, origin } from '../util.js';

export const router = Router();

const serialize = (p) => ({
  id: p.id, purpose: p.purpose, context_type: p.context_type, context_id: p.context_id,
  amount: p.amount, currency: p.currency, status: p.status, method: p.method,
  provider: p.provider, payment_url: p.payment_url, created_at: p.created_at, paid_at: p.paid_at,
});

/**
 * Créer un paiement :
 *  - purpose = contact_unlock  (annonce, produit ou service) : débloque les coordonnées
 *  - purpose = virtual_tour    (annonce) : débloque la visite virtuelle
 * Le montant est toujours calculé côté serveur.
 */
router.post('/', requireAuth, async (req, res) => {
  const { purpose, context_type: type, return_url: returnUrl } = req.body || {};
  const id = int(req.body?.context_id);
  const ctx = getContext(type, id);
  if (ctx.ownerId === req.user.id) throw new HttpError(400, 'Vous êtes l\'auteur de cette publication');
  let amount;
  let description;
  if (purpose === 'contact_unlock') {
    if (hasUnlock(req.user.id, type, id, 'contact')) throw new HttpError(409, 'Contact déjà débloqué');
    amount = ctx.contactFee;
    description = `Deblocage contact ${type} ${id}`;
  } else if (purpose === 'virtual_tour') {
    if (type !== 'listing' || !ctx.virtual_tour_url) throw new HttpError(400, 'Pas de visite virtuelle pour cette annonce');
    if (hasUnlock(req.user.id, type, id, 'virtual_tour')) throw new HttpError(409, 'Visite virtuelle déjà débloquée');
    amount = ctx.virtual_tour_price || config.fees.virtual_tour_default;
    description = `Visite virtuelle annonce ${id}`;
  } else {
    throw new HttpError(400, 'Type de paiement invalide');
  }
  const user = one('SELECT * FROM users WHERE id = ?', req.user.id);
  const p = await createPayment({ user, purpose, contextType: type, contextId: id, amount, description, returnUrl, origin: origin(req) });
  res.status(201).json(serialize(p));
});

router.get('/', requireAuth, (req, res) => {
  res.json(all('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC', req.user.id).map(serialize));
});

router.get('/:id', requireAuth, async (req, res) => {
  let p = one('SELECT * FROM payments WHERE id = ? AND user_id = ?', int(req.params.id), req.user.id);
  if (!p) throw new HttpError(404, 'Paiement introuvable');
  p = await refreshPayment(p);
  res.json(serialize(p));
});

/* ----- Webhook CinetPay : on revérifie toujours le statut auprès de CinetPay ----- */
router.post('/cinetpay/notify', async (req, res) => {
  const txId = req.body?.cpm_trans_id;
  const p = txId && one('SELECT * FROM payments WHERE transaction_id = ?', String(txId));
  if (p) await refreshPayment(p);
  res.status(200).send('OK');
});
// CinetPay ping l'URL de notification en GET pour la valider
router.get('/cinetpay/notify', (_req, res) => res.status(200).send('OK'));

/* ----- Mode simulation (développement) : fausse page de paiement mobile money ----- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function simulationOnly(_req, _res, next) {
  if (config.payment.provider !== 'simulation') return next(new HttpError(404, 'Introuvable'));
  next();
}

router.get('/simulate/:tx', simulationOnly, (req, res) => {
  const p = one('SELECT * FROM payments WHERE transaction_id = ?', String(req.params.tx));
  if (!p) throw new HttpError(404, 'Transaction inconnue');
  const labels = { contact_unlock: 'Déblocage du contact', virtual_tour: 'Visite virtuelle', caution: 'Caution (séquestre IMOMEET)' };
  res.type('html').send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Paiement IMOMEET (simulation)</title>
<style>body{font-family:system-ui,sans-serif;background:#f4f6f8;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center}
.card{background:#fff;border-radius:16px;padding:28px;max-width:380px;width:92%;box-shadow:0 8px 30px rgba(0,0,0,.08)}
h1{font-size:20px;margin:0 0 4px;color:#0b5d4b}.amount{font-size:32px;font-weight:700;margin:16px 0}.muted{color:#667;font-size:14px}
button{display:block;width:100%;margin:8px 0;padding:14px;border:0;border-radius:10px;font-size:16px;font-weight:600;cursor:pointer;background:#0b5d4b;color:#fff}
button.fail{background:#eee;color:#a00}.badge{display:inline-block;background:#fff3cd;color:#7a5b00;padding:4px 8px;border-radius:6px;font-size:12px}</style></head>
<body><div class="card"><span class="badge">MODE SIMULATION : aucun débit réel</span><h1>IMOMEET Pay</h1>
<div class="muted">${esc(labels[p.purpose] || p.purpose)} · Réf. ${esc(p.transaction_id)}</div>
<div class="amount">${p.amount.toLocaleString('fr-FR')} FCFA</div>
${p.status === 'pending' ? `<form method="post">${PAYMENT_METHODS.map((m) => `<button name="method" value="${esc(m)}">Payer avec ${esc(m)}</button>`).join('')}
<button class="fail" name="method" value="__fail">Simuler un échec</button></form>` : `<p>Statut : <b>${esc(p.status)}</b></p>`}
</div></body></html>`);
});

router.post('/simulate/:tx', simulationOnly, (req, res) => {
  const p = one('SELECT * FROM payments WHERE transaction_id = ?', String(req.params.tx));
  if (!p) throw new HttpError(404, 'Transaction inconnue');
  const method = req.body?.method;
  if (p.status === 'pending') {
    if (method === '__fail') {
      one("UPDATE payments SET status = 'failed' WHERE id = ? RETURNING id", p.id);
    } else {
      markPaid(p.id, PAYMENT_METHODS.includes(method) ? method : 'Orange Money');
    }
  }
  const back = p.return_url || `${origin(req)}/paiement/retour?pid=${p.id}`;
  const sep = back.includes('?') ? '&' : '?';
  res.redirect(303, back.includes('pid=') ? back : `${back}${sep}pid=${p.id}`);
});
