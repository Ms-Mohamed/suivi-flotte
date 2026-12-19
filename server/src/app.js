import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { buildRouter } from './routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
  // Paramètres d'URL « simples » : ?a[b]=c reste une chaîne, jamais un objet (évite l'injection d'opérateurs MongoDB).
  app.set('query parser', 'simple');
  app.use(helmet({
    contentSecurityPolicy: { useDefaults: false, directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'"], frameSrc: ["'self'", 'blob:'], objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"],
    } },
    crossOriginEmbedderPolicy: false,
  }));
  // L'interface appelle l'API sur la même origine : pas de CORS sauf origines listées dans CORS_ORIGIN.
  app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()) : false }));
  app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: Number(process.env.API_RATE_LIMIT) || 600, standardHeaders: true, legacyHeaders: false, message: { error: 'Trop de requêtes, réessayez dans une minute' } }));
  app.use(express.json({ limit: '200kb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api', buildRouter());
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route introuvable' }));

  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof ZodError) return res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.') || 'donnée'} : ${i.message}`).join(' ; ') });
    if (err?.code === 11000) return res.status(409).json({ error: err.keyPattern?.immatriculation ? 'Cette immatriculation existe déjà' : 'Cette valeur existe déjà (doublon)' });
    if (err?.name === 'CastError') return res.status(400).json({ error: 'Valeur invalide' });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Fichier trop volumineux' });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON invalide' });
    // confirm : l'action est possible mais doit être confirmée par l'utilisateur (ex. caisse qui passe en négatif).
    if (err?.status && err.status < 500) return res.status(err.status).json({ error: err.message, ...(err.confirm ? { confirm: err.confirm } : {}) });
    console.error(err);
    res.status(500).json({ error: 'Erreur interne du serveur' });
  });
  return app;
}
