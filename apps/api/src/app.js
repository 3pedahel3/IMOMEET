import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { config } from './config.js';
import { HttpError } from './auth.js';
import { UPLOAD_DIR } from './util.js';
import * as C from './constants.js';
import { router as authRouter } from './routes/auth.js';
import { router as listingsRouter } from './routes/listings.js';
import { router as conversationsRouter } from './routes/conversations.js';
import { router as paymentsRouter } from './routes/payments.js';
import { router as takeoversRouter, landlordRouter } from './routes/takeovers.js';
import { productsRouter, servicesRouter } from './routes/market.js';
import { router as meRouter } from './routes/me.js';
import { router as adminRouter } from './routes/admin.js';
import { reportsRouter, notificationsRouter, REPORT_REASONS } from './routes/community.js';
import { loadSettings, ensureAdmin } from './settings.js';

export function createApp() {
  loadSettings();
  ensureAdmin();
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
    });
    next();
  });
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'IMOMEET API', payment_provider: config.payment.provider }));
  app.get('/api/meta', (_req, res) => res.json({
    zones: C.ZONES,
    listing_kinds: C.LISTING_KINDS,
    property_types: C.PROPERTY_TYPES,
    features: C.FEATURES,
    user_roles: C.USER_ROLES,
    product_categories: C.PRODUCT_CATEGORIES,
    service_trades: C.SERVICE_TRADES,
    week_days: C.WEEK_DAYS,
    payment_methods: C.PAYMENT_METHODS,
    takeover_statuses: C.TAKEOVER_STATUSES,
    report_reasons: REPORT_REASONS,
    fees: config.fees,
    payment_provider: config.payment.provider,
  }));

  app.use('/api/auth', authRouter);
  app.use('/api/listings', listingsRouter);
  app.use('/api/conversations', conversationsRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/takeovers', takeoversRouter);
  app.use('/api/landlord', landlordRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/services', servicesRouter);
  app.use('/api/me', meRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Route inconnue')));

  // En production, l'API sert aussi l'application web compilée
  const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^(?!\/api|\/uploads).*/, (_req, res) => res.sendFile(path.join(webDist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) return res.status(400).json({ error: `Fichier refusé : ${err.message}` });
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Erreur interne du serveur' : err.message });
  });
  return app;
}
