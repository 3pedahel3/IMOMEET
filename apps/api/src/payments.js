import crypto from 'node:crypto';
import { config } from './config.js';
import { one, run, tx } from './db.js';
import { notify } from './notify.js';

const CINETPAY_BASE = 'https://api-checkout.cinetpay.com/v2';

export const newTransactionId = () => `IMO${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

/**
 * Crée un paiement en base puis l'initialise chez le prestataire.
 * Retourne la ligne payments (avec payment_url vers la page de paiement).
 */
export async function createPayment({ user, purpose, contextType, contextId, amount, description, returnUrl, origin }) {
  const base = origin || config.webPublicUrl;
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Montant invalide');
  // Pas de redirection ouverte : seulement vers l'app web ou l'app mobile
  if (returnUrl && !(returnUrl.startsWith(base) || returnUrl.startsWith(config.webPublicUrl) || /^(exp|exps|imomeet):\/\//.test(returnUrl))) returnUrl = null;
  const provider = config.payment.provider;
  const transactionId = newTransactionId();
  const { lastInsertRowid } = run(
    `INSERT INTO payments (user_id, purpose, context_type, context_id, amount, provider, transaction_id, return_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    user.id, purpose, contextType, contextId, amount, provider, transactionId, returnUrl || null,
  );
  const paymentId = Number(lastInsertRowid);

  let paymentUrl;
  if (provider === 'cinetpay') {
    // CinetPay exige un montant multiple de 5 en XOF
    const res = await fetch(`${CINETPAY_BASE}/payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apikey: config.payment.cinetpayApiKey,
        site_id: config.payment.cinetpaySiteId,
        transaction_id: transactionId,
        amount,
        currency: 'XOF',
        description: (description || 'Paiement IMOMEET').replace(/[^\p{L}\p{N} ]/gu, ' ').slice(0, 100),
        notify_url: `${base}/api/payments/cinetpay/notify`,
        return_url: `${base}/paiement/retour?pid=${paymentId}`,
        channels: 'ALL',
        lang: 'FR',
        customer_name: user.name,
        customer_surname: user.name,
        customer_phone_number: user.phone,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (data.code !== '201' || !data.data?.payment_url) {
      run(`UPDATE payments SET status = 'failed' WHERE id = ?`, paymentId);
      throw new Error(`CinetPay : ${data.message || 'initialisation impossible'}`);
    }
    paymentUrl = data.data.payment_url;
  } else {
    // Mode simulation : page de paiement servie par l'API elle-même
    paymentUrl = `${base}/api/payments/simulate/${transactionId}`;
  }
  run('UPDATE payments SET payment_url = ? WHERE id = ?', paymentUrl, paymentId);
  return one('SELECT * FROM payments WHERE id = ?', paymentId);
}

/** Interroge le prestataire pour un paiement en attente (CinetPay) et applique le résultat. */
export async function refreshPayment(payment) {
  if (payment.status !== 'pending' || payment.provider !== 'cinetpay') return payment;
  const res = await fetch(`${CINETPAY_BASE}/payment/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apikey: config.payment.cinetpayApiKey,
      site_id: config.payment.cinetpaySiteId,
      transaction_id: payment.transaction_id,
    }),
  });
  const data = await res.json().catch(() => ({}));
  const status = data.data?.status;
  if (status === 'ACCEPTED' && Number(data.data.amount) >= payment.amount) {
    markPaid(payment.id, data.data.payment_method || null);
  } else if (status === 'REFUSED' || status === 'CANCELED') {
    run(`UPDATE payments SET status = 'failed' WHERE id = ? AND status = 'pending'`, payment.id);
  }
  return one('SELECT * FROM payments WHERE id = ?', payment.id);
}

/** Marque un paiement comme payé et accorde le droit acheté (idempotent). */
export function markPaid(paymentId, method) {
  return tx(() => {
    const p = one('SELECT * FROM payments WHERE id = ?', paymentId);
    if (!p || p.status === 'paid') return p;
    run(`UPDATE payments SET status = 'paid', paid_at = datetime('now'), method = ? WHERE id = ?`, method, p.id);
    fulfill(p);
    notify(p.user_id, { type: 'paiement', title: `Paiement confirmé : ${p.amount.toLocaleString('fr-FR')} FCFA`, body: method ? `Payé par ${method}` : null, link: `/paiement/retour?pid=${p.id}` });
    return one('SELECT * FROM payments WHERE id = ?', p.id);
  });
}

function fulfill(p) {
  switch (p.purpose) {
    case 'contact_unlock':
    case 'virtual_tour': {
      const kind = p.purpose === 'contact_unlock' ? 'contact' : 'virtual_tour';
      run(
        `INSERT OR IGNORE INTO unlocks (user_id, context_type, context_id, kind, payment_id) VALUES (?, ?, ?, ?, ?)`,
        p.user_id, p.context_type, p.context_id, kind, p.id,
      );
      if (kind === 'contact') postUnlockNotice(p);
      break;
    }
    case 'caution': {
      const t = one('SELECT * FROM takeovers WHERE id = ?', p.context_id);
      if (t && t.status === 'approuvee') {
        const commission = Math.round((t.deposit_amount * config.fees.caution_commission_percent) / 100);
        run(
          `UPDATE takeovers SET status = 'caution_sequestree', payment_id = ?, commission_amount = ?, payout_amount = ?, updated_at = datetime('now') WHERE id = ?`,
          p.id, commission, t.deposit_amount - commission, t.id,
        );
        notify(t.outgoing_id, { type: 'reprise', title: 'Caution versée par votre repreneur', body: 'Elle est sécurisée par IMOMEET et vous sera reversée à la remise des clés.', link: '/mon-espace#reprises' });
        // Caution versée : les deux parties doivent se rencontrer pour la remise des clés
        run(
          `INSERT OR IGNORE INTO unlocks (user_id, context_type, context_id, kind, payment_id) VALUES (?, 'listing', ?, 'contact', ?)`,
          t.applicant_id, t.listing_id, p.id,
        );
      }
      break;
    }
    default:
      break;
  }
}

/** Message système dans la conversation : le contact est désormais visible. */
function postUnlockNotice(p) {
  const conv = one(
    'SELECT id FROM conversations WHERE context_type = ? AND context_id = ? AND requester_id = ?',
    p.context_type, p.context_id, p.user_id,
  );
  if (!conv) return;
  const owner = one('SELECT owner_id FROM conversations WHERE id = ?', conv.id);
  notify(owner.owner_id, { type: 'contact', title: 'Un intéressé a débloqué votre contact', body: 'Il va vous appeler pour organiser la visite.', link: `/messages/${conv.id}` });
  run(
    `INSERT INTO messages (conversation_id, sender_id, body, is_system) VALUES (?, ?, ?, 1)`,
    conv.id, p.user_id,
    'Contact débloqué via IMOMEET. Les coordonnées sont visibles dans la fiche ; vous pouvez organiser la visite.',
  );
  run(`UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?`, conv.id);
}

export const hasUnlock = (userId, contextType, contextId, kind) =>
  !!userId && !!one(
    'SELECT 1 FROM unlocks WHERE user_id = ? AND context_type = ? AND context_id = ? AND kind = ?',
    userId, contextType, contextId, kind,
  );
