// Appairage des téléphones des chauffeurs : le bureau génère un code à 6 caractères (envoyé par WhatsApp sous forme de lien),
// le chauffeur l'ouvre une fois, et son téléphone reste connecté tant qu'il a un dossier ouvert. Un seul téléphone par chauffeur.
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireRole, setSessionGuard, signPairedToken, publicUser, hash } from '../auth.js';
import { User, getSettings } from '../models.js';
import { Employe, Mission } from './models.js';
import { wrap, httpError, isId, zId, zIdOpt, who } from './util.js';

const { Schema } = mongoose;
const OPEN = ['planifiee', 'en_cours'];
const GRACE_MS = 3 * 3600 * 1000;       // après la fin du dossier, le chauffeur a 3 h pour finir d'envoyer son dernier rapport
const SEEN_EVERY_MS = 5 * 60 * 1000;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sans I, O, 0, 1 : impossibles à confondre sur un téléphone
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const BAD_CODE = 'Code invalide ou déjà utilisé. Demandez un nouveau code au bureau.';
const DEFAULT_APP_URL = 'https://suivi-flotte-driver-app.vercel.app';

export const DriverPairing = mongoose.models.DriverPairing || mongoose.model('DriverPairing', new Schema({
  employe: { type: Schema.Types.ObjectId, ref: 'Employe', required: true, index: true },
  mission: { type: Schema.Types.ObjectId, ref: 'Mission', default: null },
  code: { type: String, default: '' },
  etat: { type: String, enum: ['pending', 'active', 'revoked', 'closed'], default: 'pending', index: true },
  pairedAt: Date, lastSeenAt: Date, endedAt: Date, endedReason: { type: String, default: '' }, createdBy: { type: String, default: '' },
}, { timestamps: true, minimize: false }));

const newCode = () => Array.from({ length: 6 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
export const normalizeCode = (v) => String(v ?? '').toUpperCase().replace(/[\s-]/g, '');
const driverAppUrl = () => (process.env.DRIVER_APP_URL || DEFAULT_APP_URL).replace(/\/+$/, '');
export const linkFor = (code) => `${driverAppUrl()}/?code=${code}`;

/** Numéro au format international sans « + » pour wa.me (06… → 2126…). Vide si le numéro est inutilisable. */
export function waNumber(tel, countryCode = process.env.DEFAULT_COUNTRY_CODE || '212') {
  let d = String(tel || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = countryCode + d.slice(1);
  d = d.replace(/\D/g, '');
  return d.length >= 8 ? d : '';
}
export function whatsappLink({ tel, nom, societe, code }) {
  const link = linkFor(code); const prenom = String(nom || '').split(/\s+/)[0] || '';
  const text = `Bonjour ${prenom}, ouvrez l'application chauffeur${societe ? ` ${societe}` : ''} : ${link}\nCode : ${code}\n\nمرحبا ${prenom}، افتح تطبيق السائق: ${link}\nالرمز: ${code}`;
  return `https://wa.me/${waNumber(tel)}?text=${encodeURIComponent(text)}`;
}

const hasOpenDossier = (emp) => Mission.exists({ statut: { $in: OPEN }, 'trajets.chauffeur': emp });
const hasDossierOrGrace = (emp) => Mission.exists({ 'trajets.chauffeur': emp, $or: [{ statut: { $in: OPEN } }, { statut: 'terminee', updatedAt: { $gte: new Date(Date.now() - GRACE_MS) } }] });
const end = (filter, etat, reason) => DriverPairing.updateMany(filter, { $set: { etat, endedAt: new Date(), endedReason: reason } });

/** Appelé à chaque requête d'un téléphone appairé : la session n'est valable que tant qu'elle est active et que le chauffeur a un dossier. */
async function guard(pid, user) {
  if (!isId(String(pid))) return false;
  const p = await DriverPairing.findById(pid).lean();
  if (!p || p.etat !== 'active' || String(p.employe) !== String(user.employe)) return false;
  if (!(await hasDossierOrGrace(p.employe))) { await end({ _id: p._id, etat: 'active' }, 'closed', 'dossier_termine'); return false; }
  if (!p.lastSeenAt || Date.now() - new Date(p.lastSeenAt).getTime() > SEEN_EVERY_MS) await DriverPairing.updateOne({ _id: p._id }, { $set: { lastSeenAt: new Date() } });
  return true;
}
setSessionGuard(guard);

/** Compte « chauffeur » de l'employé (créé à la demande : le chauffeur ne connaît ni identifiant ni mot de passe). */
async function driverUserFor(emp) {
  const found = await User.findOne({ role: 'chauffeur', employe: emp._id });
  if (found) { if (found.actif === false) throw httpError(409, 'Le compte chauffeur est désactivé'); return found; }
  return User.create({ email: `tel-${emp._id}@chauffeurs.local`, nom: emp.nom, role: 'chauffeur', employe: emp._id, passwordHash: await hash(crypto.randomBytes(24).toString('base64url')) });
}

async function uniqueCode() {
  for (let i = 0; i < 20; i++) { const c = newCode(); if (!(await DriverPairing.exists({ code: c, etat: 'pending' }))) return c; }
  throw httpError(500, 'Impossible de générer un code, réessayez');
}

/** Route publique : le téléphone échange le code contre sa session (à monter avant requireAuth). */
export function mountPublicPairing(r) {
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false, message: { error: 'Trop de tentatives, réessayez dans 15 minutes' } });
  r.post('/auth/pair', limiter, wrap(async (req, res) => {
    const code = normalizeCode(req.body?.code);
    if (!CODE_RE.test(code)) throw httpError(400, BAD_CODE);
    const p = await DriverPairing.findOne({ code, etat: 'pending' });
    if (!p) throw httpError(400, BAD_CODE);
    const emp = await Employe.findById(p.employe, { statut: 1 }).lean();
    const user = emp && emp.statut !== 'inactif' ? await User.findOne({ role: 'chauffeur', employe: emp._id, actif: { $ne: false } }) : null;
    if (!user || !(await hasOpenDossier(p.employe))) throw httpError(400, BAD_CODE);
    // Prise atomique : deux téléphones qui tapent le même code en même temps, un seul gagne.
    const claimed = await DriverPairing.findOneAndUpdate({ _id: p._id, etat: 'pending' }, { $set: { etat: 'active', pairedAt: new Date(), lastSeenAt: new Date() } }, { new: true });
    if (!claimed) throw httpError(400, BAD_CODE);
    await end({ employe: p.employe, etat: 'active', _id: { $ne: p._id } }, 'revoked', 'remplace');   // un seul téléphone par chauffeur
    res.json({ token: signPairedToken(user, claimed._id), user: publicUser(user) });
  }));
}

/** Routes du bureau : générer / renvoyer un code, voir l'état des téléphones, retirer un téléphone. */
export function mountPairing(r) {
  const view = (p, societe) => ({
    _id: p._id, etat: p.etat === 'active' ? 'paired' : 'pending', pairedAt: p.pairedAt || null, lastSeenAt: p.lastSeenAt || null,
    employe: { _id: String(p.employe._id), nom: p.employe.nom, telephone: p.employe.telephone || '' },
    ...(p.etat === 'pending' ? { code: p.code, link: linkFor(p.code), whatsapp: whatsappLink({ tel: p.employe.telephone, nom: p.employe.nom, societe, code: p.code }) } : {}),
  });
  r.get('/driver-pairings', requireRole('saisie', 'lecture'), wrap(async (_req, res) => {
    const [rows, settings] = await Promise.all([DriverPairing.find({ etat: { $in: ['pending', 'active'] } }).populate('employe', 'nom telephone').sort({ createdAt: -1 }).lean(), getSettings()]);
    res.json({ items: rows.filter((p) => p.employe).map((p) => view(p, settings.societe || '')) });
  }));
  r.post('/driver-pairings', requireRole('saisie'), wrap(async (req, res) => {
    const { employe, mission } = z.object({ employe: zId, mission: zIdOpt }).parse(req.body);
    const emp = await Employe.findById(employe).lean();
    if (!emp || emp.statut === 'inactif') throw httpError(404, 'Chauffeur introuvable ou inactif');
    if (!(await hasOpenDossier(emp._id))) throw httpError(400, "Ce chauffeur n'a aucun dossier ouvert : créez ou planifiez d'abord son dossier");
    await driverUserFor(emp);
    await end({ employe: emp._id, etat: 'pending' }, 'revoked', 'nouveau_code');   // un nouveau code annule l'ancien, jamais utilisé
    const p = await DriverPairing.create({ employe: emp._id, mission, code: await uniqueCode(), createdBy: who(req) });
    const settings = await getSettings();
    res.status(201).json({ ...view({ ...p.toObject(), employe: emp }, settings.societe || ''), etat: 'pending' });
  }));
  r.delete('/driver-pairings/:id', requireRole('saisie'), wrap(async (req, res) => {
    if (!isId(req.params.id)) throw httpError(400, 'Identifiant invalide');
    const done = await DriverPairing.findOneAndUpdate({ _id: req.params.id, etat: { $in: ['pending', 'active'] } }, { $set: { etat: 'revoked', endedAt: new Date(), endedReason: `bureau:${who(req)}` } });
    if (!done) throw httpError(404, 'Téléphone introuvable ou déjà retiré');
    res.json({ ok: true });
  }));
}
