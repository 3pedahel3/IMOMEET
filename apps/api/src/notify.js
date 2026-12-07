import { one, run } from './db.js';

/**
 * Notification dans l'application. Si une notification non lue existe déjà pour le même lien
 * (ex. plusieurs messages dans la même conversation), on la met à jour au lieu d'en empiler.
 */
export function notify(userId, { type, title, body = null, link = null }) {
  if (!userId) return;
  const existing = link && one('SELECT id FROM notifications WHERE user_id = ? AND link = ? AND type = ? AND read_at IS NULL', userId, link, type);
  if (existing) {
    run("UPDATE notifications SET title = ?, body = ?, created_at = datetime('now') WHERE id = ?", title, body, existing.id);
  } else {
    run('INSERT INTO notifications (user_id, type, title, body, link) VALUES (?, ?, ?, ?, ?)', userId, type, title, body, link);
  }
}
