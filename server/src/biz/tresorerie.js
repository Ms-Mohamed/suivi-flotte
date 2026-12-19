// Menus « deplacement » (vue par chauffeur / dossier), « control cash » (relevé bancaire rapproché) et « TMSA ».
import crypto from 'node:crypto';
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { r2 } from '../../../shared/doc.js';
import { mountCrud } from './crud.js';
import { wrap, httpError, isId, zDate, zDateOpt, zId, zAmount, zMoney, zText } from './util.js';
import { Mission, ReleveBancaire, TmsaAction, Caisse, Paiement, PaiementFournisseur, PaiementST } from './models.js';
import { addDays } from '../ops.js';
import { dayRange } from './dossiers.js';
import { rawUpload } from './files.js';
import { splitCsv, toNumber, toDate } from './couts.js';

export const TMSA_TYPES = { inspection: 'Inspection', audit: 'Audit', formation: 'Formation', incident: 'Incident', maintenance: 'Maintenance', autre: 'Autre' };
const MATCH_DAYS = 10;
const LINK_MODELS = { paiement: Paiement, paiement_fournisseur: PaiementFournisseur, paiement_st: PaiementST, caisse: Caisse };
/** Empreinte d'une ligne de relevé ; n distingue les lignes identiques d'un même fichier. */
const bankKey = (d, n) => crypto.createHash('sha1').update([d.date, d.sens, d.montant, d.libelle, d.reference, n].join('|')).digest('hex');

/** Déplacements : avances remises et dépenses du chauffeur, par chauffeur et par dossier. */
async function deplacements(q) {
  const range = dayRange(q);
  if (q.chauffeur && !isId(q.chauffeur)) throw httpError(400, 'Filtre invalide');
  const docs = await Mission.find({ statut: { $ne: 'annulee' }, 'trajets.0': { $exists: true } }).populate('client', 'nom').populate('trajets.chauffeur', 'nom matricule').populate('trajets.truck', 'immatriculation').lean();
  const items = docs.flatMap((m) => m.trajets.map((t) => ({ dossierId: String(m._id), ref: m.ref, client: m.client?.nom || '', chauffeur: t.chauffeur, truck: t.truck, depart: t.depart, arrivee: t.arrivee,
    date: t.dateDepart || m.dateMission, km: t.kmCamion || 0, avance: t.avance || 0, avanceMode: t.avanceMode, depenses: t.depensesChauffeur || 0 })))
    .filter((t) => t.date >= range.from && t.date <= range.to && (!q.chauffeur || String(t.chauffeur?._id) === q.chauffeur));
  const group = (keyOf, labelOf) => {
    const map = new Map();
    for (const t of items) {
      const k = keyOf(t); const cur = map.get(k) || { key: k, ...labelOf(t), trajets: 0, km: 0, avance: 0, depenses: 0 };
      cur.trajets += 1; cur.km = r2(cur.km + t.km); cur.avance = r2(cur.avance + t.avance); cur.depenses = r2(cur.depenses + t.depenses); map.set(k, cur);
    }
    return [...map.values()].map((x) => ({ ...x, solde: r2(x.avance - x.depenses) }));
  };
  const parChauffeur = group((t) => String(t.chauffeur?._id || 'sans'), (t) => ({ nom: t.chauffeur?.nom || 'Sans chauffeur' })).sort((a, b) => b.avance - a.avance);
  const parDossier = group((t) => t.dossierId, (t) => ({ ref: t.ref, client: t.client })).sort((a, b) => b.key.localeCompare(a.key));
  const sum = (k) => r2(items.reduce((s, t) => s + t[k], 0));
  return { items, parChauffeur, parDossier, totals: { avance: sum('avance'), depenses: sum('depenses'), solde: r2(sum('avance') - sum('depenses')), km: sum('km') } };
}

/** Rapprochement : mouvements de même montant à ± 10 jours (paiements clients, fournisseurs, sous-traitants, caisse). */
async function suggestions(line) {
  const from = addDays(line.date, -MATCH_DAYS); const to = addDays(line.date, MATCH_DAYS);
  const near = { date: { $gte: from, $lte: to }, montant: { $gte: line.montant - 0.01, $lte: line.montant + 0.01 } };
  const sources = line.sens === 'credit'
    ? [[Paiement, 'paiement', (p) => `Paiement client ${p.reference || ''}`.trim()]]
    : [[PaiementFournisseur, 'paiement_fournisseur', (p) => `Paiement fournisseur ${p.reference || ''}`.trim()], [PaiementST, 'paiement_st', (p) => `Paiement sous-traitant ${p.reference || ''}`.trim()]];
  sources.push([Caisse, 'caisse', (c) => `Caisse ${c.sens === 'entree' ? 'entrée' : 'sortie'} — ${c.libelle}`]);
  const found = await Promise.all(sources.map(async ([M, type, label]) => (await M.find(near).sort({ date: 1 }).limit(20).lean()).map((x) => ({ type, id: String(x._id), date: x.date, montant: x.montant, libelle: label(x) }))));
  return found.flat();
}

const lineBody = z.object({
  date: zDate, libelle: z.string().trim().min(1, 'Libellé obligatoire').max(200), reference: zText(60), montant: zAmount, sens: z.enum(['credit', 'debit']),
  pointe: z.boolean().default(false), lien: z.object({ type: zText(40), id: zText(40), libelle: zText(200) }).default({}), observation: zText(500),
});
const tmsaBody = z.object({
  date: zDate, mission: zId, type: z.enum(Object.keys(TMSA_TYPES)), description: zText(1000), responsable: zText(80), echeance: zDateOpt,
  statut: z.enum(['ouvert', 'clos']).default('ouvert'), cout: zMoney, observation: zText(1000),
});

export function mountTresorerie(r) {
  const canWrite = requireRole('saisie');
  r.get('/deplacements', wrap(async (req, res) => res.json(await deplacements(req.query))));

  mountCrud(r, {
    path: '/releve-bancaire', Model: ReleveBancaire, body: lineBody, sort: { date: -1, createdAt: -1 }, dateField: 'date', filters: ['sens', 'pointe'], search: ['libelle', 'reference', 'lien.libelle'],
    pre: async (b, req, ex) => {
      if (!b.pointe) { b.lien = { type: '', id: '', libelle: '' }; return; }
      if (!b.lien?.id) return;                       // pointée à la main, sans mouvement rattaché
      // Le mouvement rapproché doit exister et n'être rapproché qu'une fois.
      const M = LINK_MODELS[b.lien.type];
      if (!M || !isId(b.lien.id) || !(await M.exists({ _id: b.lien.id }))) throw httpError(404, 'Mouvement rapproché introuvable');
      const dup = await ReleveBancaire.findOne({ 'lien.type': b.lien.type, 'lien.id': b.lien.id, ...(ex ? { _id: { $ne: ex._id } } : {}) }).lean();
      if (dup) throw httpError(409, `Ce mouvement est déjà rapproché de la ligne du ${dup.date} (${dup.libelle})`);
    },
    summary: (docs) => {
      const s = (f) => r2(docs.filter(f).reduce((a, d) => a + d.montant, 0));
      return { kpis: { total: docs.length, pointees: docs.filter((d) => d.pointe).length, nonPointees: docs.filter((d) => !d.pointe).length, credit: s((d) => d.sens === 'credit'), debit: s((d) => d.sens === 'debit') } };
    },
  });
  r.get('/releve-bancaire/:id/suggestions', wrap(async (req, res) => {
    if (!isId(req.params.id)) throw httpError(400, 'Identifiant invalide');
    const line = await ReleveBancaire.findById(req.params.id).lean(); if (!line) throw httpError(404, 'Ligne introuvable');
    res.json({ items: await suggestions(line) });
  }));
  /** Import d'un relevé bancaire CSV : date, libellé, montant (signé) ou colonnes débit / crédit. */
  r.post('/releve-bancaire/import', canWrite, rawUpload, wrap(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw httpError(400, 'Fichier vide');
    const rows = splitCsv(req.body.toString('utf8'));
    if (rows.length < 2) throw httpError(400, 'Aucune ligne à importer');
    const head = rows[0].map((h) => h.toLowerCase());
    const find = (re) => head.findIndex((h) => re.test(h));
    const c = { date: find(/date/), libelle: find(/libell|label|descr|operation|opération|motif/), montant: find(/^montant|amount|bedrag/), debit: find(/d[ée]bit/), credit: find(/cr[ée]dit/), ref: find(/r[ée]f/) };
    if (c.date < 0 || c.libelle < 0 || (c.montant < 0 && c.debit < 0 && c.credit < 0)) throw httpError(400, 'Colonnes attendues : date, libellé, montant (ou débit / crédit)');
    const docs = rows.slice(1).slice(0, 5000).map((r0) => {
      const signed = c.montant >= 0 ? toNumber(r0[c.montant]) : toNumber(r0[c.credit]) - toNumber(r0[c.debit]);
      return { date: toDate(r0[c.date]), libelle: String(r0[c.libelle] || '').slice(0, 200), reference: c.ref >= 0 ? String(r0[c.ref] || '').slice(0, 60) : '', montant: r2(Math.abs(signed)), sens: signed >= 0 ? 'credit' : 'debit' };
    }).filter((d) => d.date && d.libelle && d.montant > 0);
    // Réimporter le même relevé (ou un relevé qui chevauche) ne recrée pas les lignes déjà présentes.
    const seen = new Map();
    for (const d of docs) { const base = bankKey(d, 0); const n = (seen.get(base) || 0) + 1; seen.set(base, n); d.importKey = bankKey(d, n); }
    const existing = new Set((await ReleveBancaire.find({ importKey: { $in: docs.map((d) => d.importKey) } }, { importKey: 1 }).lean()).map((d) => d.importKey));
    const fresh = docs.filter((d) => !existing.has(d.importKey));
    if (fresh.length) await ReleveBancaire.insertMany(fresh);
    res.json({ crees: fresh.length, doublons: docs.length - fresh.length, ignores: rows.length - 1 - fresh.length });
  }));

  mountCrud(r, {
    path: '/tmsa', Model: TmsaAction, body: tmsaBody, populate: [{ path: 'mission', select: 'ref client dateMission' }], sort: { date: -1, createdAt: -1 }, dateField: 'date',
    filters: ['mission', 'statut', 'type'], refFilters: ['mission'], search: ['description', 'responsable', 'mission.ref', 'observation'],
    pre: async (b) => { if (!(await Mission.exists({ _id: b.mission }))) throw httpError(404, 'Dossier introuvable'); },
    view: (d) => ({ ...d, typeLabel: TMSA_TYPES[d.type] || d.type }),
    summary: (docs) => ({ kpis: { total: docs.length, ouvertes: docs.filter((d) => d.statut === 'ouvert').length, closes: docs.filter((d) => d.statut === 'clos').length, cout: r2(docs.reduce((s, d) => s + (d.cout || 0), 0)) } }),
  });
}
