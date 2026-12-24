// Application chauffeurs : le chauffeur (rôle « chauffeur ») saisit ses relevés depuis son téléphone ; le bureau les consulte et valide les pleins.
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { Operation, User, getSettings } from '../models.js';
import { localTime, CODE_GAZOLE } from '../../../shared/calc.js';
import { r2 } from '../../../shared/doc.js';
import { typeChauffeur } from '../../../shared/salaire.js';
import { estDepense } from '../../../shared/depense.js';
import { wrap, httpError, isId, today, zDateOpt, zIdOpt, zMoney, zText } from './util.js';
import { DriverLog, Employe, Mission } from './models.js';
import { rawUpload, storeUpload, sendStored, removeStored } from './files.js';
import { dayRange } from './dossiers.js';
import { paieDuTelephone } from './salaireChauffeur.js';
import { openPanneFromSos, startMissionFromLog, addExpenseToMission, arriveeNationale, annulerArriveeNationale } from './driverLinks.js';

export const LOG_TYPES = { debut: 'Début de service', fin: 'Fin de service', controle: 'Contrôle camion / remorque', plein: 'Plein gasoil / AdBlue', document: 'Document (CMR, chargement…)', evenement: 'Événement (passation, urgence, frais, message…)' };
const MAX_PHOTOS = 10;
const MAX_DATA_KEYS = 30;
const CANCEL_WINDOW_MS = 10 * 60 * 1000;   // le chauffeur peut annuler un envoi fait par erreur pendant 10 minutes (tant que le bureau ne l'a pas validé)
const nowHM = () => localTime();

const logBody = z.object({
  type: z.enum(Object.keys(LOG_TYPES)), truck: zIdOpt, remorque: zText(40), mission: zIdOpt, date: zDateOpt, heure: z.string().regex(/^(\d{2}:\d{2})?$/).default(''),
  moment: z.enum(['', 'depart', 'pause', 'changement']).default(''), km: zMoney, reservoir: z.number().min(0).max(100).default(0),
  litres: zMoney, montant: zMoney, produit: z.enum(['diesel', 'adblue']).default('diesel'),
  checklist: z.object({ authorisations: z.boolean().default(false), cmr: z.boolean().default(false), ma: z.boolean().default(false), tryptique: z.boolean().default(false) }).default({}),
  note: zText(500),
  // Événement générique : action en minuscules + données à plat et bornées (aucun objet imbriqué, clés sans « _ » initial pour éviter __proto__).
  action: z.string().regex(/^([a-z][a-z0-9_]{0,29})?$/, 'Action invalide').default(''),
  data: z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,29}$/), z.union([z.string().max(300), z.number().finite(), z.boolean(), z.array(z.string().max(60)).max(10)])).default({})
    .refine((d) => Object.keys(d).length <= MAX_DATA_KEYS, `Maximum ${MAX_DATA_KEYS} champs`),
  clientId: z.string().regex(/^([A-Za-z0-9_-]{1,60})?$/, 'Identifiant d\'envoi invalide').default(''),
}).superRefine((b, ctx) => {
  if (b.type === 'evenement' && !b.action) ctx.addIssue({ code: 'custom', path: ['action'], message: 'Indiquez l\'action' });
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
/** Camions qu'un chauffeur peut déclarer : son camion affecté (RH) et ceux de ses trajets planifiés ou en cours. */
async function driverTrucks(emp) {
  const ids = new Set(emp.truck?._id ? [String(emp.truck._id)] : []);
  const missions = await Mission.find({ statut: { $in: ['planifiee', 'en_cours'] }, 'trajets.chauffeur': emp._id }, { trajets: 1 }).lean();
  for (const m of missions) for (const t of m.trajets) if (String(t.chauffeur) === String(emp._id) && t.truck) ids.add(String(t.truck));
  return ids;
}
/** Plein du même camion, même jour, même quantité (± 2 %) déjà en base (ex. importé d'une facture carte carburant). */
export const samePlein = (truck, date, litres, extra = {}) => Operation.findOne({ kind: 'plein', truck, date, supprime: { $ne: true }, 'meta.litres': { $gte: litres * 0.98, $lte: litres * 1.02 }, ...extra });
const publicLog = (l) => ({ ...l, photos: (l.photos || []).map(({ chemin, ...p }) => p) });
const legDriver = (t) => String(t.chauffeur?._id ?? t.chauffeur ?? '');
/**
 * Vue d'un dossier pour un chauffeur : ses tronçons, leur rang parmi tous les tronçons du dossier (« 1/2 »),
 * son type (national, international, les deux : le téléphone n'affiche que les questions utiles), l'avance qui lui est remise et — pour la passation — qui conduit les autres tronçons (nom, téléphone, camion).
 */
export function driverView(m, empId) {
  const mine = [], autres = []; let avance = 0, leg = 0;
  m.trajets.forEach((t, i) => {
    if (legDriver(t) === String(empId)) {
      if (!leg) leg = i + 1;
      avance += t.avance || 0;
      mine.push({ depart: t.depart, arrivee: t.arrivee, dateDepart: t.dateDepart, dateArrivee: t.dateArrivee, truck: t.truck, remorque: t.remorque || '' });
    } else autres.push({ leg: i + 1, depart: t.depart, arrivee: t.arrivee, dateDepart: t.dateDepart, chauffeur: t.chauffeur?.nom || '', tel: t.chauffeur?.telephone || '', truck: t.truck?.immatriculation || '' });
  });
  return { _id: m._id, ref: m.ref, client: m.client?.nom || '', statut: m.statut, leg, legs: m.trajets.length, type: typeChauffeur(m.trajets.filter((t) => legDriver(t) === String(empId))), avance, trajets: mine, autres };
}

export function mountDriverApp(r) {
  // ---------- Côté chauffeur ----------
  r.get('/driver/me', wrap(async (req, res) => {
    const emp = await driverOf(req);
    const missions = await Mission.find({ statut: { $in: ['planifiee', 'en_cours'] }, 'trajets.chauffeur': emp._id }).populate('client', 'nom').populate('trajets.truck', 'immatriculation').populate('trajets.chauffeur', 'nom telephone').sort({ dateMission: 1 }).lean();
    const logs = await DriverLog.find({ employe: emp._id, date: today() }).sort({ createdAt: -1 }).lean();
    const settings = await getSettings();   // seulement le nom et le téléphone du bureau : jamais RIB, ICE ou autres données de la société
    res.json({
      employe: { _id: emp._id, nom: emp.nom, matricule: emp.matricule }, truck: emp.truck || null,
      bureau: { societe: settings.societe || '', telephone: settings.entreprise?.telephone || '' },
      missions: missions.map((m) => driverView(m, emp._id)),
      aujourdhui: logs.map(publicLog),
      // La paie est un complément : une erreur de calcul ne doit pas bloquer l'application du chauffeur.
      paie: await paieDuTelephone(emp).catch((err) => { console.error('[paie-chauffeur]', err.message); return null; }),
    });
  }));
  r.post('/driver/logs', wrap(async (req, res) => {
    const emp = await driverOf(req);
    const b = logBody.parse(req.body);
    if (b.mission && !(await Mission.exists({ _id: b.mission, 'trajets.chauffeur': emp._id }))) throw httpError(404, 'Dossier introuvable pour ce chauffeur');
    if (b.truck && !(await driverTrucks(emp)).has(String(b.truck))) throw httpError(403, "Ce camion ne vous est pas affecté (ni par la RH, ni sur un de vos trajets en cours)");
    // Envoi rejoué par le téléphone (réseau coupé après l'envoi) : on renvoie le relevé déjà enregistré au lieu d'en créer un second.
    const already = async () => (b.clientId ? DriverLog.findOne({ employe: emp._id, clientId: b.clientId }).lean() : null);
    const known = await already();
    if (known) return res.status(200).json(publicLog(known));
    try {
      const log = await DriverLog.create({ ...b, employe: emp._id, user: req.user._id, truck: b.truck || (b.action === 'deplacement' ? null : emp.truck?._id) || null, date: b.date || today(), heure: b.heure || nowHM() });
      // Liens avec le reste du projet : un échec ici ne doit jamais faire perdre le relevé au chauffeur (il est déjà enregistré).
      for (const link of [() => openPanneFromSos(log, emp), () => startMissionFromLog(log), () => arriveeNationale(log)]) {
        try { await link(); } catch (err) { console.error('[driver-link]', err.message); }
      }
      res.status(201).json(publicLog(log.toObject()));
    } catch (e) {
      if (e?.code === 11000 && b.clientId) return res.status(200).json(publicLog(await already()));   // deux envois identiques simultanés
      throw e;
    }
  }));
  r.get('/driver/logs', wrap(async (req, res) => {
    const emp = await driverOf(req);
    const lire = (filtre) => DriverLog.find({ employe: emp._id, ...filtre }).populate('truck', 'immatriculation').sort({ date: -1, createdAt: -1 });
    const recents = await lire({}).limit(100).lean();
    // Les frais des dossiers ouverts sont toujours complets : le téléphone en déduit « Dépensé » et « Reste » de l'avance.
    const ouverts = (await Mission.find({ statut: { $in: ['planifiee', 'en_cours'] }, 'trajets.chauffeur': emp._id }, { ref: 1 }).lean());
    const frais = await lire({ $or: [{ action: 'frais', mission: { $in: ouverts.map((m) => m._id) } }, { action: 'deplacement', 'data.dossier': { $in: ouverts.map((m) => m.ref) } }], _id: { $nin: recents.map((l) => l._id) } }).lean();
    res.json({ items: [...recents, ...frais].map(publicLog) });
  }));
  r.post('/driver/logs/:id/photos', rawUpload, wrap(async (req, res) => {
    const emp = await driverOf(req);
    if (!isId(req.params.id)) throw httpError(400, 'Identifiant invalide');
    const log = await DriverLog.findOne({ _id: req.params.id, employe: emp._id }); if (!log) throw httpError(404, 'Relevé introuvable');
    if (log.valide) throw httpError(409, 'Relevé déjà validé par le bureau');
    if (log.photos.length >= MAX_PHOTOS) throw httpError(400, `Maximum ${MAX_PHOTOS} photos par relevé`);
    const f = await storeUpload(req, `drv-${log._id}`);
    // Même nom de photo déjà reçu (envoi rejoué par le téléphone) : on garde la première, on jette la seconde.
    if (log.photos.some((p) => p.nom === f.nom)) { await removeStored(f); return res.json(publicLog(log.toObject())); }
    log.photos.push({ ...f, type: 'photo', at: new Date(), par: req.user.nom || req.user.email }); await log.save();
    res.json(publicLog(log.toObject()));
  }));
  /** Annulation d'un envoi fait par erreur : le sien, récent, pas encore validé par le bureau. Les photos sont supprimées avec. */
  r.delete('/driver/logs/:id', wrap(async (req, res) => {
    const emp = await driverOf(req);
    if (!isId(req.params.id)) throw httpError(400, 'Identifiant invalide');
    const log = await DriverLog.findOne({ _id: req.params.id, employe: emp._id }); if (!log) throw httpError(404, 'Relevé introuvable');
    if (log.valide) throw httpError(409, 'Déjà validé par le bureau : appelez-le pour le corriger');
    if (Date.now() - new Date(log.createdAt).getTime() > CANCEL_WINDOW_MS) throw httpError(409, 'Trop tard pour annuler (plus de 10 minutes) : appelez le bureau');
    for (const p of log.photos) await removeStored(p);
    await annulerArriveeNationale(log);
    await log.deleteOne();
    res.json({ ok: true });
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
  /**
   * Fil d'activité : ce que les chauffeurs ont envoyé depuis `since` (nouveaux relevés, photos ajoutées ensuite).
   * Sans `since` valide : seulement l'heure du serveur, pour que le bureau parte de « maintenant » sans rien rejouer.
   * Les actions du bureau (validation, commentaire) ne comptent pas : seuls la création et les dates des photos font foi.
   */
  r.get('/driver-activity', office, wrap(async (req, res) => {
    const now = new Date();
    const since = req.query.since ? new Date(String(req.query.since)) : null;
    if (!since || Number.isNaN(since.getTime())) return res.json({ now: now.toISOString(), items: [] });
    const logs = await DriverLog.find({ $or: [{ createdAt: { $gt: since } }, { 'photos.at': { $gt: since } }] })
      .populate('employe', 'nom').populate('mission', 'ref').populate('truck', 'immatriculation').sort({ createdAt: 1 }).limit(50).lean();
    const items = logs.map((l) => ({
      _id: l._id, employe: l.employe ? { _id: String(l.employe._id), nom: l.employe.nom } : null, mission: l.mission ? { _id: String(l.mission._id), ref: l.mission.ref } : null,
      truck: l.truck?.immatriculation || '', date: l.date, heure: l.heure, type: l.type, action: l.action, note: l.note, data: l.data || {}, km: l.km, litres: l.litres, produit: l.produit,
      montant: l.montant, remorque: l.remorque, reservoir: l.reservoir, createdAt: l.createdAt,
      photos: (l.photos || []).length, newPhotos: (l.photos || []).filter((p) => p.at && new Date(p.at) > since).length, isNew: new Date(l.createdAt) > since,
    }));
    res.json({ now: now.toISOString(), items });
  }));
  /** Suivi du jour : une carte par chauffeur (service commencé ?, km, gasoil, frais, photos, urgences, avance restante). */
  r.get('/driver-suivi', office, wrap(async (req, res) => {
    const date = req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : today();
    const [users, logs, missions] = await Promise.all([
      User.find({ role: 'chauffeur', employe: { $ne: null } }, { employe: 1 }).lean(),
      DriverLog.find({ date }).populate('truck', 'immatriculation').populate('mission', 'ref').sort({ createdAt: 1 }).lean(),
      Mission.find({ statut: { $in: ['planifiee', 'en_cours'] } }).populate('client', 'nom').lean(),
    ]);
    const ids = new Set([...users.map((u) => String(u.employe)), ...logs.map((l) => String(l.employe))]);
    const emps = await Employe.find({ _id: { $in: [...ids] } }, { nom: 1, matricule: 1, telephone: 1 }).populate('truck', 'immatriculation').lean();
    const items = emps.map((e) => {
      const mine = logs.filter((l) => String(l.employe) === String(e._id));
      const ev = (a) => mine.filter((l) => l.type === 'evenement' && l.action === a);
      const debut = mine.find((l) => l.type === 'debut'); const fin = [...mine].reverse().find((l) => l.type === 'fin');
      const kms = mine.map((l) => l.km).filter((k) => k > 0);
      const dossiers = missions.filter((m) => m.trajets.some((t) => String(t.chauffeur) === String(e._id)));
      const avance = dossiers.reduce((s, m) => s + m.trajets.filter((t) => String(t.chauffeur) === String(e._id)).reduce((a, t) => a + (t.avance || 0), 0), 0);
      const depenses = mine.filter((l) => l.type === 'evenement' && estDepense(l));
      const frais = depenses.reduce((s, l) => s + (l.data?.montantMad || (String(l.data?.devise).toLowerCase() === 'eur' ? 0 : l.montant) || 0), 0);
      const fraisEur = depenses.filter((l) => String(l.data?.devise).toLowerCase() === 'eur' && !l.data?.montantMad).reduce((s, l) => s + l.montant, 0);
      const last = mine[mine.length - 1];
      return {
        employe: { _id: e._id, nom: e.nom, telephone: e.telephone || '' }, truck: mine.find((l) => l.truck)?.truck?.immatriculation || e.truck?.immatriculation || '',
        dossiers: dossiers.map((m) => ({ _id: m._id, ref: m.ref, client: m.client?.nom || '', statut: m.statut })),
        etat: fin ? 'termine' : debut ? 'en_service' : mine.length ? 'actif' : 'absent',
        debutHeure: debut?.heure || '', finHeure: fin?.heure || '', kmDebut: debut?.km || 0, kmDernier: kms.length ? Math.max(...kms) : 0,
        litres: r2(mine.filter((l) => l.type === 'plein' && l.produit === 'diesel').reduce((s, l) => s + l.litres, 0)),
        pleins: mine.filter((l) => l.type === 'plein').length, aValider: mine.filter((l) => !l.valide && (l.type === 'plein' || (l.type === 'evenement' && estDepense(l)))).length,
        frais: r2(frais), fraisEur: r2(fraisEur), avance: r2(avance), reste: r2(avance - frais), photos: mine.reduce((s, l) => s + (l.photos?.length || 0), 0),
        urgences: ev('sos').map((l) => ({ _id: l._id, heure: l.heure, genre: l.data?.genre || '', roule: l.data?.roule !== false, note: l.note || '', panne: l.data?.panneId || '' })),
        messages: ev('message').map((l) => ({ heure: l.heure, texte: l.note || l.data?.texte || '' })), releves: mine.length,
        derniere: last ? { heure: last.heure, type: last.type, action: last.action || '' } : null,
      };
    }).sort((a, b) => (b.urgences.length - a.urgences.length) || a.employe.nom.localeCompare(b.employe.nom));
    res.json({ date, items, kpis: {
      chauffeurs: items.length, enService: items.filter((i) => i.etat === 'en_service' || i.etat === 'actif').length, absents: items.filter((i) => i.etat === 'absent').length,
      urgences: items.reduce((s, i) => s + i.urgences.length, 0), aValider: items.reduce((s, i) => s + i.aValider, 0), litres: r2(items.reduce((s, i) => s + i.litres, 0)), frais: r2(items.reduce((s, i) => s + i.frais, 0)),
    } });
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
  /** Commentaire du bureau sur un relevé (anomalie, précision demandée, consigne…) : horodaté et signé, jamais effaçable. */
  r.post('/driver-logs/:id/commentaire', requireRole('saisie'), wrap(async (req, res) => {
    if (!isId(req.params.id)) throw httpError(400, 'Identifiant invalide');
    const { texte } = z.object({ texte: zText(500).refine((t) => t.trim().length > 0, 'Commentaire vide') }).parse(req.body);
    const log = await DriverLog.findById(req.params.id); if (!log) throw httpError(404, 'Relevé introuvable');
    log.commentaires.push({ at: new Date(), par: req.user.nom || req.user.email, texte: texte.trim() }); await log.save();
    res.status(201).json({ commentaires: log.commentaires });
  }));
  r.post('/driver-logs/:id/valider', requireRole('saisie'), wrap(async (req, res) => {
    if (!isId(req.params.id)) throw httpError(400, 'Identifiant invalide');
    const log = await DriverLog.findById(req.params.id).populate('employe', 'nom'); if (!log) throw httpError(404, 'Relevé introuvable');
    if (log.valide) throw httpError(409, 'Relevé déjà validé');
    if (log.type === 'plein') {
      if (!log.truck) throw httpError(400, 'Aucun camion sur ce plein');
      // Déjà importé depuis la facture carte carburant : on y rattache le relevé au lieu de compter le plein deux fois.
      const known = await samePlein(log.truck, log.date, log.litres, { 'meta.driverLogId': { $exists: false } });
      if (known) {
        known.meta = { ...(known.meta || {}), kmCompteur: known.meta?.kmCompteur || log.km || 0, chauffeur: known.meta?.chauffeur || log.employe?.nom || '', driverLogId: String(log._id) };
        known.markModified('meta'); known.historique.push({ at: new Date(), par: req.user.nom || req.user.email, action: 'modification', avant: { driverLogId: null } }); await known.save();
        log.operation = known._id; log.valide = true; log.validation = { at: new Date(), par: req.user.nom || req.user.email }; await log.save();
        return res.json({ ok: true, operation: known._id, fusion: true });
      }
      const op = await Operation.create({
        truck: log.truck, date: log.date, month: log.date.slice(0, 7), code: CODE_GAZOLE, montant: log.montant || 0, km: 0, kind: 'plein', note: `Plein saisi par ${log.employe?.nom || 'le chauffeur'}`,
        createdBy: req.user.nom || req.user.email, meta: { kmCompteur: log.km || 0, litres: log.litres, prixLitre: log.litres ? r2((log.montant || 0) / log.litres) : 0, source: 'externe', chauffeur: log.employe?.nom || '', produit: log.produit, driverLogId: String(log._id) },
        historique: [{ at: new Date(), par: req.user.nom || req.user.email, action: 'creation' }],
      });
      log.operation = op._id;
    }
    if (log.type === 'evenement' && estDepense(log)) await addExpenseToMission(log);
    log.valide = true; log.validation = { at: new Date(), par: req.user.nom || req.user.email }; await log.save();
    res.json({ ok: true, operation: log.operation });
  }));
}
