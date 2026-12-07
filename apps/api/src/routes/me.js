import { Router } from 'express';
import { all } from '../db.js';
import { requireAuth } from '../auth.js';
import { serializeListing } from './listings.js';

/** Tableau de bord de l'utilisateur connecté. */
export const router = Router();
router.use(requireAuth);

router.get('/listings', (req, res) => {
  const rows = all("SELECT * FROM listings WHERE owner_id = ? AND status <> 'archivee' ORDER BY created_at DESC", req.user.id);
  res.json(rows.map((l) => serializeListing(req, l)));
});

router.get('/favorites', (req, res) => {
  const rows = all(
    "SELECT l.* FROM favorites f JOIN listings l ON l.id = f.listing_id WHERE f.user_id = ? AND l.status <> 'archivee' ORDER BY l.created_at DESC",
    req.user.id,
  );
  res.json(rows.map((l) => serializeListing(req, l)));
});

router.get('/unlocks', (req, res) => {
  res.json(all('SELECT context_type, context_id, kind, created_at FROM unlocks WHERE user_id = ? ORDER BY created_at DESC', req.user.id));
});
