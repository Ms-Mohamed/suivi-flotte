// Dossiers (menu « Dossier ») : documents joints, trajets (km camion / km client), historique, coûts gasoil/péage/AdBlue de la période, chiffre d'affaires.
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { Operation } from '../models.js';
import { CODE_GAZOLE } from '../../../shared/calc.js';
import { r2, revenuDossier } from '../../../shared/doc.js';
import { wrap, httpError, isId, zId } from './util.js';
import { Mission } from './models.js';
import { validDate, isoWeek } from '../ops.js';
import { rawUpload, storeUpload, sendStored, removeStored } from './files.js';
import { histo, missionCost, missionView, missionPop } from './commercial.js';

export const DOSSIER_DOCS = { tryptique: 'Triptyque', cmr: 'CMR', packing_list: 'Packing list', facture: 'Facture', bl: 'BL', bad: 'BAD', autre: 'Autre' };
export const CODE_PEAGE = '61420000';
const LIVE = { statut: { $nin: ['annulee', 'brouillon'] } };

const isAdblue = (o) => o.meta?.produit === 'adblue' || /adblue/i.test(o.note || '');
export const costCategory = (o) => (o.code === CODE_PEAGE ? 'peage' : o.code === CODE_GAZOLE ? (isAdblue(o) ? 'adblue' : 'diesel') : null);

/** Période (from/to AAAA-MM-JJ) facultative, validée. */
export function dayRange(q) {
  for (const d of [q.from, q.to]) if (d && (typeof d !== 'string' || !validDate(d))) throw httpError(400, 'Date invalide (AAAA-MM-JJ)');
  return { from: q.from || '0000-01-01', to: q.to || '9999-12-31' };
}
const inRange = (d, { from, to }) => !!d && d >= from && d <= to;
const loadDossier = async (id) => {
  if (!isId(id)) throw httpError(400, 'Identifiant invalide');
  const m = await Mission.findById(id); if (!m) throw httpError(404, 'Dossier introuvable');
  return m;
};
const viewOne = async (id) => { let q = Mission.findById(id); for (const p of missionPop) q = q.populate(p); return missionView(await q.lean()); };

/** Opérations gasoil / péage / AdBlue des camions du dossier pendant les dates de chaque trajet (hors opérations créées par le dossier lui-même). */
/** Fenêtres (camion, du, au) pendant lesquelles un camion travaille pour le dossier : une par trajet, ou celle du dossier s'il n'a pas de trajet. */
const missionWindows = (m) => {
  const windows = (m.trajets || []).filter((t) => t.truck).map((t) => ({ truck: t.truck, from: t.dateDepart || m.dateMission, to: t.dateArrivee || t.dateDepart || m.dateMission }));
  if (!windows.length && m.truck) windows.push({ truck: m.truck, from: m.dateChargement || m.dateMission, to: m.dateDechargement || m.dateMission });
  return windows;
};
async function periodOperations(m) {
  const windows = missionWindows(m);
  const ors = windows.map((w) => ({ truck: w.truck, date: { $gte: w.from, $lte: w.to } }));
  const linked = (m.operationsLiees || []).map(String);
  const filter = { supprime: { $ne: true }, 'meta.missionId': { $exists: false }, code: { $in: [CODE_GAZOLE, CODE_PEAGE] } };
  const found = ors.length ? await Operation.find({ ...filter, $or: ors }).populate('truck', 'immatriculation').sort({ date: 1 }).lean() : [];
  const extra = linked.length ? await Operation.find({ _id: { $in: linked, $nin: found.map((o) => o._id) } }).populate('truck', 'immatriculation').lean() : [];
  return [...found, ...extra].map((o) => ({ _id: String(o._id), date: o.date, truck: o.truck, categorie: costCategory(o), montant: o.montant, litres: o.meta?.litres || 0, note: o.note || o.meta?.station || '', lie: linked.includes(String(o._id)) }));
}

/**
 * Pour chaque opération {truck, date} : le dossier auquel elle revient. Une dépense n'est rattachée qu'à UN dossier :
 * 'lie' (un seul dossier couvre ce camion à cette date), 'aucun', 'ambigu' (plusieurs dossiers) ou 'facture' (dossier déjà facturé, intouchable).
 */
export async function planDossierLinks(items) {
  const trucks = [...new Set(items.map((o) => String(o.truck || '')).filter(Boolean))];
  if (!trucks.length) return items.map(() => ({ etat: 'aucun' }));
  const missions = await Mission.find({ ...LIVE, $or: [{ 'trajets.truck': { $in: trucks } }, { truck: { $in: trucks } }] });
  const wins = missions.map((m) => ({ m, w: missionWindows(m.toObject()) }));
  return items.map((o) => {
    const hits = wins.filter(({ w }) => w.some((x) => String(x.truck) === String(o.truck) && o.date >= x.from && o.date <= x.to)).map((h) => h.m);
    if (!hits.length) return { etat: 'aucun' };
    if (hits.length > 1) return { etat: 'ambigu', refs: hits.map((h) => h.ref) };
    return { etat: hits[0].facture ? 'facture' : 'lie', mission: hits[0] };
  });
}
/** Rattache des opérations (carburant/péage importées) à leur dossier et recalcule le coût du dossier. Retourne le décompte par cas. */
export async function linkOpsToDossiers(ops, par) {
  const plan = await planDossierLinks(ops);
  const out = { lies: 0, aucun: 0, ambigus: 0, factures: 0 }; const byMission = new Map();
  plan.forEach((p, i) => {
    if (p.etat !== 'lie') { out[{ aucun: 'aucun', ambigu: 'ambigus', facture: 'factures' }[p.etat]] += 1; return; }
    const k = String(p.mission._id); if (!byMission.has(k)) byMission.set(k, { m: p.mission, ops: [] });
    byMission.get(k).ops.push(ops[i]); out.lies += 1;
  });
  for (const { m, ops: list } of byMission.values()) {
    m.operationsLiees = [...(m.operationsLiees || []), ...list.map((o) => o._id)];
    const all = await Operation.find({ _id: { $in: m.operationsLiees }, supprime: { $ne: true } }).lean();
    m.coutsLies = r2(all.reduce((t, o) => t + o.montant, 0));
    m.coutTotal = missionCost(m, m.coutsLies);
    m.historique.push({ at: new Date(), par, action: 'couts', details: `${list.length} dépense(s) carburant/péage importée(s) et rattachée(s) automatiquement` });
    await m.save();
  }
  return out;
}

/** Dossier auquel une opération est rattachée (coûts liés), ou null. */
export const missionLinkedTo = (opId) => Mission.findOne({ operationsLiees: opId }, { ref: 1 }).lean();
/** Après modification d'une opération rattachée : recalcule les coûts liés et le coût total du dossier. */
export async function refreshLinkedCosts(opId) {
  for (const m of await Mission.find({ operationsLiees: opId })) {
    const ops = await Operation.find({ _id: { $in: m.operationsLiees }, supprime: { $ne: true } }).lean();
    m.coutsLies = r2(ops.reduce((s, o) => s + o.montant, 0));
    m.coutTotal = missionCost(m, m.coutsLies);
    await m.save();
  }
}

const TURNOVER_GROUPS = {
  dossier: (m) => [m.ref, `${m.ref} — ${m.client?.nom || ''}`],
  week: (m) => { const w = isoWeek(m.dateMission); const k = `${w.annee}-S${String(w.semaine).padStart(2, '0')}`; return [k, k]; },
  month: (m) => [m.dateMission.slice(0, 7), m.dateMission.slice(0, 7)],
  truck: (m) => (m.truck ? [String(m.truck._id), m.truck.immatriculation] : ['st', m.sousTraitant?.nom ? `Sous-traité · ${m.sousTraitant.nom}` : 'Sans camion']),
  client: (m) => [String(m.client?._id || ''), m.client?.nom || '—'],
};

export function mountDossiers(r) {
  const canWrite = requireRole('saisie');

  // ---------- Documents du dossier ----------
  r.post('/missions/:id/documents', canWrite, rawUpload, wrap(async (req, res) => {
    const type = String(req.query.type || '');
    if (!DOSSIER_DOCS[type]) throw httpError(400, 'Type de document inconnu');
    const m = await loadDossier(req.params.id);
    if ((m.documents || []).length >= 50) throw httpError(400, 'Maximum 50 documents par dossier');
    const f = await storeUpload(req, `dossier-${m._id}`);
    m.documents.push({ ...f, type, at: new Date(), par: req.user.nom || req.user.email });
    m.historique.push(histo(req, 'document', `${DOSSIER_DOCS[type]} ajouté : ${f.nom}`));
    await m.save();
    res.json(await viewOne(m._id));
  }));
  r.get('/missions/:id/documents/:docId', wrap(async (req, res) => {
    const m = await loadDossier(req.params.id);
    const d = m.documents.id(req.params.docId); if (!d) throw httpError(404, 'Document introuvable');
    await sendStored(res, d);
  }));
  r.delete('/missions/:id/documents/:docId', canWrite, wrap(async (req, res) => {
    const m = await loadDossier(req.params.id);
    const d = m.documents.id(req.params.docId); if (!d) throw httpError(404, 'Document introuvable');
    await removeStored(d);
    m.historique.push(histo(req, 'document', `${DOSSIER_DOCS[d.type] || d.type} supprimé : ${d.nom}`));
    d.deleteOne(); await m.save();
    res.json({ ok: true });
  }));
  r.get('/dossiers/documents', wrap(async (req, res) => {
    const docs = await Mission.find({ 'documents.0': { $exists: true } }).populate('client', 'nom').sort({ dateMission: -1 }).lean();
    const items = docs.flatMap((m) => m.documents.map(({ chemin, ...d }) => ({ ...d, missionId: String(m._id), ref: m.ref, client: m.client?.nom || '', typeLabel: DOSSIER_DOCS[d.type] || d.type })))
      .filter((d) => !req.query.type || d.type === req.query.type);
    res.json({ items, total: items.length });
  }));

  // ---------- Historique de tous les dossiers ----------
  r.get('/dossiers/historique', wrap(async (req, res) => {
    const range = dayRange(req.query);
    const docs = await Mission.find({}, { ref: 1, client: 1, historique: 1 }).populate('client', 'nom').lean();
    const items = docs.flatMap((m) => (m.historique || []).map((h) => ({ ...h, missionId: String(m._id), ref: m.ref, client: m.client?.nom || '' })))
      .filter((h) => inRange(new Date(h.at).toISOString().slice(0, 10), range))
      .sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 1000);
    res.json({ items, total: items.length });
  }));

  // ---------- Trajets (déplacements A → B, km camion / km client) ----------
  r.get('/dossiers/trajets', wrap(async (req, res) => {
    const range = dayRange(req.query);
    for (const k of ['truck', 'chauffeur']) if (req.query[k] && !isId(req.query[k])) throw httpError(400, 'Filtre invalide');
    const docs = await Mission.find({ statut: { $ne: 'annulee' }, 'trajets.0': { $exists: true } }).populate('client', 'nom').populate('trajets.truck', 'immatriculation').populate('trajets.chauffeur', 'nom matricule').sort({ dateMission: -1 }).lean();
    const items = docs.flatMap((m) => m.trajets.map((t, i) => ({
      dossierId: String(m._id), ref: m.ref, client: m.client?.nom || '', statut: m.statut, index: i, truck: t.truck, chauffeur: t.chauffeur, remorque: t.remorque,
      depart: t.depart, arrivee: t.arrivee, dateDepart: t.dateDepart || m.dateMission, dateArrivee: t.dateArrivee, kmCamion: t.kmCamion || 0, kmClient: t.kmClient || 0,
      ecart: r2((t.kmCamion || 0) - (t.kmClient || 0)), avance: t.avance || 0, avanceMode: t.avanceMode, depenses: t.depensesChauffeur || 0, note: t.note,
    }))).filter((t) => inRange(t.dateDepart, range) && (!req.query.truck || String(t.truck?._id) === req.query.truck) && (!req.query.chauffeur || String(t.chauffeur?._id) === req.query.chauffeur));
    const sum = (k) => r2(items.reduce((s, t) => s + t[k], 0));
    res.json({ items, total: items.length, totals: { kmCamion: sum('kmCamion'), kmClient: sum('kmClient'), ecart: sum('ecart'), avance: sum('avance'), depenses: sum('depenses') } });
  }));

  // ---------- Gasoil / péage / AdBlue de la période du dossier ----------
  r.get('/missions/:id/couts-periode', wrap(async (req, res) => {
    const m = await loadDossier(req.params.id);
    const items = await periodOperations(m.toObject());
    res.json({ items, totalLie: r2(items.filter((o) => o.lie).reduce((s, o) => s + o.montant, 0)) });
  }));
  r.put('/missions/:id/couts-lies', canWrite, wrap(async (req, res) => {
    const { operationIds } = z.object({ operationIds: z.array(zId).max(500) }).parse(req.body);
    const m = await loadDossier(req.params.id);
    if (m.facture) throw httpError(409, 'Dossier déjà facturé : annulez ou supprimez la facture pour modifier ses coûts');
    const ops = await Operation.find({ _id: { $in: operationIds }, supprime: { $ne: true } }).lean();
    if (ops.length !== new Set(operationIds).size) throw httpError(404, 'Opération introuvable');
    // Une dépense n'est rattachée qu'à un seul dossier (sinon elle serait comptée dans deux marges).
    const taken = await Mission.findOne({ _id: { $ne: m._id }, operationsLiees: { $in: ops.map((o) => o._id) } }, { ref: 1 }).lean();
    if (taken) throw httpError(409, `Une de ces dépenses est déjà rattachée au dossier ${taken.ref}`);
    m.operationsLiees = ops.map((o) => o._id);
    m.coutsLies = r2(ops.reduce((s, o) => s + o.montant, 0));
    m.coutTotal = missionCost(m, m.coutsLies);
    m.historique.push(histo(req, 'couts', `${ops.length} dépense(s) gasoil/péage/AdBlue rattachée(s) : ${m.coutsLies}`));
    await m.save();
    res.json(await viewOne(m._id));
  }));

  // ---------- Chiffre d'affaires par dossier / semaine / mois / camion / client ----------
  r.get('/reports/turnover', wrap(async (req, res) => {
    const group = String(req.query.group || 'dossier');
    const keyOf = TURNOVER_GROUPS[group]; if (!keyOf) throw httpError(400, 'Regroupement inconnu');
    const range = dayRange(req.query);
    const docs = await Mission.find({ ...LIVE, dateMission: { $gte: range.from, $lte: range.to } }).populate('client', 'nom').populate('truck', 'immatriculation').populate('sousTraitant', 'nom').lean();
    const map = new Map();
    for (const m of docs) {
      const [key, label] = keyOf(m);
      const cur = map.get(key) || { key, label, n: 0, ca: 0, couts: 0, ...(group === 'dossier' ? { dossierId: String(m._id) } : {}) };
      cur.n += 1; cur.ca = r2(cur.ca + revenuDossier(m)); cur.couts = r2(cur.couts + (m.coutTotal || 0));
      map.set(key, cur);
    }
    const items = [...map.values()].map((x) => ({ ...x, marge: r2(x.ca - x.couts), margePct: x.ca ? r2(((x.ca - x.couts) / x.ca) * 100) : 0 }))
      .sort((a, b) => (group === 'week' || group === 'month' ? b.key.localeCompare(a.key) : b.ca - a.ca));
    const ca = r2(items.reduce((s, x) => s + x.ca, 0)); const couts = r2(items.reduce((s, x) => s + x.couts, 0));
    res.json({ group, items, totals: { n: docs.length, ca, couts, marge: r2(ca - couts) } });
  }));
}
