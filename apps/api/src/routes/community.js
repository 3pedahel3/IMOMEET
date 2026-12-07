import { Router } from 'express';
import { all, one, run } from '../db.js';
import { HttpError, requireAuth } from '../auth.js';
import { int } from '../util.js';

/* ======================= Signalements ======================= */
export const REPORT_REASONS = {
  arnaque: 'Arnaque / fausse annonce',
  contournement: 'Demande de paiement ou de contact hors plateforme',
  deja_loue: 'Logement déjà loué / indisponible',
  prix: 'Prix ou informations trompeurs',
  comportement: 'Comportement abusif ou insultant',
  autre: 'Autre',
};
const TARGETS = {
  listing: 'SELECT id FROM listings WHERE id = ?',
  product: 'SELECT id FROM products WHERE id = ?',
  service: 'SELECT id FROM services WHERE id = ?',
  user: 'SELECT id FROM users WHERE id = ?',
  conversation: 'SELECT id FROM conversations WHERE id = ? AND (requester_id = ? OR owner_id = ?)',
};

export const reportsRouter = Router();

reportsRouter.post('/', requireAuth, (req, res) => {
  const { target_type: type, reason, details } = req.body || {};
  const id = int(req.body?.target_id);
  if (!TARGETS[type]) throw new HttpError(400, 'Type de signalement invalide');
  if (!REPORT_REASONS[reason]) throw new HttpError(400, 'Motif invalide');
  const params = type === 'conversation' ? [id, req.user.id, req.user.id] : [id];
  if (!one(TARGETS[type], ...params)) throw new HttpError(404, 'Élément introuvable');
  if (one("SELECT 1 FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'ouvert'", req.user.id, type, id)) {
    throw new HttpError(409, 'Vous avez déjà signalé cet élément, la modération va l’examiner');
  }
  run('INSERT INTO reports (reporter_id, target_type, target_id, reason, details) VALUES (?, ?, ?, ?, ?)',
    req.user.id, type, id, reason, details ? String(details).slice(0, 1000) : null);
  res.status(201).json({ ok: true, message: 'Merci, la modération IMOMEET va examiner ce signalement.' });
});

/* ======================= Notifications ======================= */
export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', (req, res) => {
  const items = all('SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50', req.user.id);
  const unread = one('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL', req.user.id).n;
  res.json({ unread, items });
});

notificationsRouter.post('/read-all', (req, res) => {
  run("UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL", req.user.id);
  res.json({ ok: true });
});

notificationsRouter.post('/:id/read', (req, res) => {
  run("UPDATE notifications SET read_at = datetime('now') WHERE id = ? AND user_id = ?", int(req.params.id), req.user.id);
  res.json({ ok: true });
});
