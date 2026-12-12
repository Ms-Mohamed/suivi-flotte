// Application chauffeurs : le chauffeur (rôle « chauffeur ») saisit ses relevés depuis son téléphone ; le bureau les consulte et valide les pleins.
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { Operation } from '../models.js';
import { CODE_GAZOLE } from '../../../shared/calc.js';
import { r2 } from '../../../shared/doc.js';
import { wrap, httpError, isId, today, zDateOpt, zIdOpt, zMoney, zText } from './util.js';
import { DriverLog, Employe, Mission } from './models.js';
import { rawUpload, storeUpload, sendStored } from './files.js';
import { dayRange } from './dossiers.js';

export const LOG_TYPES = { debut: 'Début de service', fin: 'Fin de service', controle: 'Contrôle camion / remorque', plein: 'Plein gasoil / AdBlue', document: 'Document (CMR, chargement…)' };
const MAX_PHOTOS = 10;
const nowHM = () => new Date().toISOString().slice(11, 16);

const logBody = z.object({
  type: z.enum(Object.keys(LOG_TYPES)), truck: zIdOpt, remorque: zText(40), mission: zIdOpt, date: zDateOpt, heure: z.string().regex(/^(\d{2}:\d{2})?$/).default(''),
  moment: z.enum(['', 'depart', 'pause', 'changement']).default(''), km: zMoney, reservoir: z.number().min(0).max(100).default(0),
  litres: zMoney, montant: zMoney, produit: z.enum(['diesel', 'adblue']).default('diesel'),
  checklist: z.object({ authorisations: z.boolean().default(false), cmr: z.boolean().default(false), ma: z.boolean().default(false), tryptique: z.boolean().default(false) }).default({}),
  note: zText(500),
}).superRefine((b, ctx) => {
  if (b.type === 'plein' && !(b.litres > 0)) ctx.addIssue({ code: 'custom', path: ['litres'], message: 'Indiquez les litres' });
  if ((b.type === 'debut' || b.type === 'fin') && !(b.km > 0)) ctx.addIssue({ code: 'custom', path: ['km'], message: 'Indiquez le kilométrage' });
});

/** Le chauffeur connecté : son employé et son camion habituel. */
async function driverOf(req) {
  if (req.user.role !== 'chauffeur' || !req.user.employe) throw httpError(403, "Réservé à l'application chauffeurs");
  const emp = await Employe.findById(req.user.employe).populate('truck', 'immatriculation marque modele').lean();
  if (!emp || emp.statut === 'inactif') throw httpError(403, 'Compte chauffeur inactif');
  return emp;
}
const publicLog = (l) => ({ ...l, photos: (l.photos || []).map(({ chemin, ...p }) => p) });

export function mountDriverApp(r) {
  // ---------- Côté chauffeur ----------
  r.get('/driver/me', wrap(async (req, res) => {
    const emp = await driverOf(req);
    const missions = await Mission.find({ statut: { $in: ['planifiee', 'en_cours'] }, 'trajets.chauffeur': emp._id }).populate('client', 'nom').populate('trajets.truck', 'immatriculation').sort({ dateMission: 1 }).lean();
    const logs = await DriverLog.find({ employe: emp._id, date: today() }).sort({ createdAt: -1 }).lean();
    res.json({
      employe: { _id: emp._id, nom: emp.nom, matricule: emp.matricule }, truck: emp.truck || null,
      missions: missions.map((m) => ({ _id: m._id, ref: m.ref, client: m.client?.nom || '', statut: m.statut, trajets: m.trajets.filter((t) => String(t.chauffeur) === String(emp._id)).map((t) => ({ depart: t.depart, arrivee: t.arrivee, dateDepart: t.dateDepart, dateArrivee: t.dateArrivee, truck: t.truck })) })),
      aujourdhui: logs.map(publicLog),
    });
  }));
  r.post('/driver/logs', wrap(async (req, res) => {
    const emp = await driverOf(req);
    const b = logBody.parse(req.body);
    if (b.mission && !(await Mission.exists({ _id: b.mission, 'trajets.chauffeur': emp._id }))) throw httpError(404, 'Dossier introuvable pour ce chauffeur');
    const log = await DriverLog.create({ ...b, employe: emp._id, user: req.user._id, truck: b.truck || emp.truck?._id || null, date: b.date || today(), heure: b.heure || nowHM() });
    res.status(201).json(publicLog(log.toObject()));
  }));
  r.get('/driver/logs', wrap(async (req, res) => {
    const emp = await driverOf(req);
    res.json({ items: (await DriverLog.find({ employe: emp._id }).populate('truck', 'immatriculation').sort({ date: -1, createdAt: -1 }).limit(100).lean()).map(publicLog) });
  }));
  r.post('/driver/logs/:id/photos', rawUpload, wrap(async (req, res) => {
    const emp = await driverOf(req);
    if (!isId(req.params.id)) throw httpError(400, 'Identifiant invalide');
    const log = await DriverLog.findOne({ _id: req.params.id, employe: emp._id }); if (!log) throw httpError(404, 'Relevé introuvable');
    if (log.valide) throw httpError(409, 'Relevé déjà validé par le bureau');
    if (log.photos.length >= MAX_PHOTOS) throw httpError(400, `Maximum ${MAX_PHOTOS} photos par relevé`);
    const f = await storeUpload(req, `drv-${log._id}`);
    log.photos.push({ ...f, type: 'photo', at: new Date(), par: req.user.nom || req.user.email }); await log.save();
    res.json(publicLog(log.toObject()));
  }));

  // ---------- Côté bureau ----------
  const office = requireRole('saisie', 'lecture');
  r.get('/driver-logs', office, wrap(async (req, res) => {
    const range = dayRange(req.query);
    for (const k of ['employe', 'truck']) if (req.query[k] && !isId(req.query[k])) throw httpError(400, 'Filtre invalide');
    const f = { date: { $gte: range.from, $lte: range.to } };
    if (req.query.employe) f.employe = req.query.employe;
    if (req.query.truck) f.truck = req.query.truck;
    if (req.query.type) { if (!LOG_TYPES[req.query.type]) throw httpError(400, 'Type inconnu'); f.type = req.query.type; }
    const items = (await DriverLog.find(f).populate('employe', 'nom matricule').populate('truck', 'immatriculation').populate('mission', 'ref').sort({ date: -1, createdAt: -1 }).limit(1000).lean()).map(publicLog);
    res.json({ items, total: items.length, kpis: { total: items.length, aValider: items.filter((l) => l.type === 'plein' && !l.valide).length, photos: items.reduce((s, l) => s + l.photos.length, 0) } });
  }));
  /** Fiche km : kilométrage de début et de fin de service par chauffeur, camion et jour. */
  r.get('/driver-logs/fiche-km', office, wrap(async (req, res) => {
    const range = dayRange(req.query);
    const logs = await DriverLog.find({ type: { $in: ['debut', 'fin'] }, date: { $gte: range.from, $lte: range.to } }).populate('employe', 'nom').populate('truck', 'immatriculation').sort({ date: 1, createdAt: 1 }).lean();
    const map = new Map();
    for (const l of logs) {
      const k = `${l.date}|${l.employe?._id}|${l.truck?._id || ''}`;
      const cur = map.get(k) || { date: l.date, chauffeur: l.employe?.nom || '', truck: l.truck?.immatriculation || '', kmDebut: 0, kmFin: 0, reservoirDebut: null, reservoirFin: null };
      if (l.type === 'debut' && !cur.kmDebut) { cur.kmDebut = l.km; cur.reservoirDebut = l.reservoir; }
      if (l.type === 'fin') { cur.kmFin = l.km; cur.reservoirFin = l.reservoir; }
      map.set(k, cur);
    }
    const items = [...map.values()].map((x) => ({ ...x, distance: x.kmDebut && x.kmFin ? r2(x.kmFin - x.kmDebut) : 0 })).reverse();
    res.json({ items, total: items.length });
  }));
  r.get('/driver-logs/:id/photos/:n', office, wrap(async (req, res) => {
    if (!isId(req.params.id)) throw httpError(400, 'Identifiant invalide');
    const log = await DriverLog.findById(req.params.id).lean(); if (!log) throw httpError(404, 'Relevé introuvable');
    await sendStored(res, log.photos?.[Number(req.params.n)]);
  }));
  r.post('/driver-logs/:id/valider', requireRole('saisie'), wrap(async (req, res) => {
    if (!isId(req.params.id)) throw httpError(400, 'Identifiant invalide');
    const log = await DriverLog.findById(req.params.id).populate('employe', 'nom'); if (!log) throw httpError(404, 'Relevé introuvable');
    if (log.valide) throw httpError(409, 'Relevé déjà validé');
    if (log.type === 'plein') {
      if (!log.truck) throw httpError(400, 'Aucun camion sur ce plein');
      const op = await Operation.create({
        truck: log.truck, date: log.date, month: log.date.slice(0, 7), code: CODE_GAZOLE, montant: log.montant || 0, km: 0, kind: 'plein', note: `Plein saisi par ${log.employe?.nom || 'le chauffeur'}`,
        createdBy: req.user.nom || req.user.email, meta: { kmCompteur: log.km || 0, litres: log.litres, prixLitre: log.litres ? r2((log.montant || 0) / log.litres) : 0, source: 'externe', chauffeur: log.employe?.nom || '', produit: log.produit, driverLogId: String(log._id) },
        historique: [{ at: new Date(), par: req.user.nom || req.user.email, action: 'creation' }],
      });
      log.operation = op._id;
    }
    log.valide = true; await log.save();
    res.json({ ok: true, operation: log.operation });
  }));
}
