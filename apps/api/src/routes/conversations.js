import { Router } from 'express';
import { all, one, run } from '../db.js';
import { HttpError, requireAuth, publicProfile } from '../auth.js';
import { hasUnlock } from '../payments.js';
import { maskContacts } from '../privacy.js';
import { getContext, int } from '../util.js';
import { notify } from '../notify.js';

/**
 * Messagerie interne anonyme : les participants ne voient que leurs pseudos.
 * Les coordonnées (téléphone, email, WhatsApp…) sont masquées tant que le
 * demandeur n'a pas payé le déblocage du contact.
 */
export const router = Router();
router.use(requireAuth);

function load(req) {
  const c = one('SELECT * FROM conversations WHERE id = ?', int(req.params.id));
  if (!c || (c.requester_id !== req.user.id && c.owner_id !== req.user.id)) throw new HttpError(404, 'Conversation introuvable');
  return c;
}

const contactUnlocked = (c) => hasUnlock(c.requester_id, c.context_type, c.context_id, 'contact');

function serialize(c, viewerId) {
  const otherId = c.requester_id === viewerId ? c.owner_id : c.requester_id;
  let context;
  try {
    const ctx = getContext(c.context_type, c.context_id);
    context = { type: c.context_type, id: c.context_id, title: ctx.title, contact_fee: ctx.contactFee };
  } catch {
    context = { type: c.context_type, id: c.context_id, title: 'Élément supprimé' };
  }
  const last = one('SELECT body, created_at, sender_id, is_system FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', c.id);
  const unread = one('SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ? AND sender_id <> ? AND read_at IS NULL AND is_system = 0', c.id, viewerId).n;
  return {
    id: c.id,
    context,
    my_role: c.requester_id === viewerId ? 'demandeur' : 'annonceur',
    other: publicProfile(one('SELECT * FROM users WHERE id = ?', otherId)),
    contact_unlocked: contactUnlocked(c),
    last_message: last || null,
    unread,
    last_message_at: c.last_message_at,
  };
}

function addMessage(c, senderId, body) {
  const text = String(body || '').trim().slice(0, 2000);
  if (!text) throw new HttpError(400, 'Message vide');
  const { text: safe, masked } = contactUnlocked(c) ? { text, masked: false } : maskContacts(text);
  const { lastInsertRowid } = run('INSERT INTO messages (conversation_id, sender_id, body, masked) VALUES (?, ?, ?, ?)', c.id, senderId, safe, masked ? 1 : 0);
  run("UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?", c.id);
  const sender = one('SELECT pseudo FROM users WHERE id = ?', senderId);
  notify(senderId === c.requester_id ? c.owner_id : c.requester_id, {
    type: 'message', title: `Nouveau message de ${sender.pseudo}`, body: safe.slice(0, 120), link: `/messages/${c.id}`,
  });
  return one('SELECT * FROM messages WHERE id = ?', Number(lastInsertRowid));
}

const serializeMessage = (m, viewerId) => ({
  id: m.id,
  body: m.body,
  mine: !m.is_system && m.sender_id === viewerId,
  is_system: !!m.is_system,
  masked: !!m.masked,
  read: !!m.read_at,
  created_at: m.created_at,
});

// Démarrer (ou retrouver) une conversation sur une annonce / un produit / un service
router.post('/', (req, res) => {
  const { context_type: type, context_id: id, message } = req.body || {};
  const ctx = getContext(type, int(id));
  if (ctx.ownerId === req.user.id) throw new HttpError(400, 'Vous êtes l\'auteur de cette publication');
  run('INSERT OR IGNORE INTO conversations (context_type, context_id, requester_id, owner_id) VALUES (?, ?, ?, ?)', type, ctx.id, req.user.id, ctx.ownerId);
  const c = one('SELECT * FROM conversations WHERE context_type = ? AND context_id = ? AND requester_id = ?', type, ctx.id, req.user.id);
  let sent = null;
  if (message) sent = serializeMessage(addMessage(c, req.user.id, message), req.user.id);
  res.status(201).json({ conversation: serialize(c, req.user.id), message: sent });
});

router.get('/', (req, res) => {
  const rows = all('SELECT * FROM conversations WHERE requester_id = ? OR owner_id = ? ORDER BY last_message_at DESC', req.user.id, req.user.id);
  res.json(rows.map((c) => serialize(c, req.user.id)));
});

router.get('/unread-count', (req, res) => {
  const n = one(
    `SELECT COUNT(*) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE (c.requester_id = ? OR c.owner_id = ?) AND m.sender_id <> ? AND m.read_at IS NULL AND m.is_system = 0`,
    req.user.id, req.user.id, req.user.id,
  ).n;
  res.json({ unread: n });
});

router.get('/:id', (req, res) => {
  const c = load(req);
  const after = int(req.query.after, 0);
  const msgs = all('SELECT * FROM messages WHERE conversation_id = ? AND id > ? ORDER BY id LIMIT 200', c.id, after);
  run("UPDATE messages SET read_at = datetime('now') WHERE conversation_id = ? AND sender_id <> ? AND read_at IS NULL", c.id, req.user.id);
  res.json({ conversation: serialize(c, req.user.id), messages: msgs.map((m) => serializeMessage(m, req.user.id)) });
});

router.post('/:id/messages', (req, res) => {
  const c = load(req);
  const m = addMessage(c, req.user.id, req.body?.body);
  res.status(201).json(serializeMessage(m, req.user.id));
});
