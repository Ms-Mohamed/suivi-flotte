// Documents chauffeurs (passeport, visa, CNSS…), documents du bureau (juridique, leasing, CNSS, assurances, licence de transport)
// et documents transporteurs (HV Holland), avec alarmes d'expiration.
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { mountCrud } from './crud.js';
import { wrap, httpError, isId, today, zDateOpt, zIdOpt, zText } from './util.js';
import { DocumentAdmin, Employe, Transporteur } from './models.js';
import { docStatut } from './fleetExtra.js';
import { rawUpload, storeUpload, sendStored, removeStored } from './files.js';

export const ADMIN_DOC_TYPES = {
  chauffeur: { passeport: 'Passeport', visa: 'Visa', cnss: 'CNSS', permis: 'Permis de conduire', carte_pro: 'Carte professionnelle', autre: 'Autre' },
  bureau: { juridique: 'Document juridique', leasing: 'Contrat de leasing', cnss: 'CNSS', assurance: 'Assurance', licence_transport: 'Licence de transport', autre: 'Autre' },
  transporteur: { licence: 'Licence', assurance: 'Assurance', autre: 'Autre' },
};
export const ALERT_STATUSES = ['expire', 'j7', 'j15', 'j30'];
const typeLabel = (scope, type) => ADMIN_DOC_TYPES[scope]?.[type] || type;

const body = z.object({
  scope: z.enum(['chauffeur', 'bureau', 'transporteur']), employe: zIdOpt, transporteur: zIdOpt, type: z.string().trim().min(1).max(40),
  numero: zText(60), dateEmission: zDateOpt, dateExpiration: zDateOpt, observation: zText(500),
}).superRefine((b, ctx) => {
  if (!ADMIN_DOC_TYPES[b.scope][b.type]) ctx.addIssue({ code: 'custom', path: ['type'], message: 'Type de document inconnu pour cette catégorie' });
  if (b.scope === 'chauffeur' && !b.employe) ctx.addIssue({ code: 'custom', path: ['employe'], message: 'Choisissez le chauffeur' });
  if (b.scope === 'transporteur' && !b.transporteur) ctx.addIssue({ code: 'custom', path: ['transporteur'], message: 'Choisissez le transporteur' });
  if (b.dateEmission && b.dateExpiration && b.dateExpiration < b.dateEmission) ctx.addIssue({ code: 'custom', path: ['dateExpiration'], message: "L'expiration précède l'émission" });
});

/** Le document le plus récent par (catégorie, titulaire, type) : un renouvellement masque l'ancien. */
const latest = (docs) => { const m = new Map(); for (const d of docs) { const k = `${d.scope}|${d.employe?._id || d.employe || ''}|${d.transporteur?._id || d.transporteur || ''}|${d.type}`; const c = m.get(k); if (!c || (d.dateExpiration || '') > (c.dateExpiration || '')) m.set(k, d); } return [...m.values()]; };

/** Alarmes : documents expirés ou expirant dans 30 jours (chauffeurs, bureau, transporteurs). */
export async function documentAlerts(scope) {
  const t = today();
  const docs = latest(await DocumentAdmin.find({ dateExpiration: { $ne: '' }, ...(scope ? { scope } : {}) }).populate('employe', 'nom statut').populate('transporteur', 'nom actif').lean());
  const rows = docs.filter((d) => d.employe?.statut !== 'inactif' && d.transporteur?.actif !== false).map((d) => ({
    id: String(d._id), scope: d.scope, titulaire: d.employe?.nom || d.transporteur?.nom || 'Bureau', type: d.type, typeLabel: typeLabel(d.scope, d.type), numero: d.numero, dateExpiration: d.dateExpiration, ...docStatut(d, t),
  }));
  if (!scope || scope === 'transporteur') {
    for (const c of await Transporteur.find({ actif: { $ne: false } }).lean()) {
      for (const [field, type, num] of [['licenceExpiration', 'licence', 'licence'], ['assuranceExpiration', 'assurance', 'assurance']]) {
        if (c[field]) rows.push({ id: `${c._id}-${type}`, scope: 'transporteur', titulaire: c.nom, type, typeLabel: typeLabel('transporteur', type), numero: c[num] || '', dateExpiration: c[field], ...docStatut({ dateExpiration: c[field] }, t) });
      }
    }
  }
  const items = rows.filter((x) => ALERT_STATUSES.includes(x.statut)).sort((a, b) => a.jours - b.jours);
  const c = (s) => items.filter((x) => x.statut === s).length;
  return { kpis: { expire: c('expire'), j7: c('j7'), j15: c('j15'), j30: c('j30'), total: items.length }, items };
}

export function mountDocuments(r) {
  const canWrite = requireRole('saisie');
  mountCrud(r, {
    path: '/documents-admin', Model: DocumentAdmin, body, read: ['saisie'], sort: { dateExpiration: 1 }, filters: ['scope', 'employe', 'transporteur', 'type'], refFilters: ['employe', 'transporteur'],
    populate: [{ path: 'employe', select: 'nom matricule' }, { path: 'transporteur', select: 'nom' }], search: ['numero', 'type', 'employe.nom', 'transporteur.nom', 'observation'],
    pre: async (b) => {
      if (b.scope !== 'chauffeur') b.employe = null;
      if (b.scope !== 'transporteur') b.transporteur = null;
      if (b.employe && !(await Employe.exists({ _id: b.employe }))) throw httpError(404, 'Chauffeur introuvable');
      if (b.transporteur && !(await Transporteur.exists({ _id: b.transporteur }))) throw httpError(404, 'Transporteur introuvable');
    },
    view: (d) => { const { fichier, ...rest } = d; return { ...rest, ...docStatut(d), typeLabel: typeLabel(d.scope, d.type), aFichier: !!fichier?.chemin, fichierNom: fichier?.nom || '' }; },
    postFilter: (docs, q) => (q.statut ? docs.filter((d) => (q.statut === 'alerte' ? ALERT_STATUSES.includes(docStatut(d).statut) : docStatut(d).statut === q.statut)) : docs),
    onDelete: (d) => removeStored(d.fichier),
    summary: (docs) => { const c = { expire: 0, j7: 0, j15: 0, j30: 0 }; for (const d of docs) { const s = docStatut(d).statut; if (c[s] !== undefined) c[s]++; } return { kpis: { total: docs.length, ...c } }; },
  });
  const load = async (id) => { if (!isId(id)) throw httpError(400, 'Identifiant invalide'); const d = await DocumentAdmin.findById(id); if (!d) throw httpError(404, 'Document introuvable'); return d; };
  r.post('/documents-admin/:id/fichier', canWrite, rawUpload, wrap(async (req, res) => {
    const d = await load(req.params.id);
    const f = await storeUpload(req, `doc-${d._id}`);
    await removeStored(d.fichier); d.fichier = f; await d.save();
    res.json({ ok: true, fichier: { nom: f.nom, taille: f.taille } });
  }));
  r.get('/documents-admin/:id/fichier', canWrite, wrap(async (req, res) => sendStored(res, (await load(req.params.id)).fichier)));
  r.delete('/documents-admin/:id/fichier', canWrite, wrap(async (req, res) => {
    const d = await load(req.params.id); await removeStored(d.fichier); d.fichier = { nom: '', mime: '', taille: 0, chemin: '' }; await d.save(); res.json({ ok: true });
  }));
  r.get('/alertes-documents', wrap(async (req, res) => {
    const scope = req.query.scope ? String(req.query.scope) : '';
    if (scope && !ADMIN_DOC_TYPES[scope]) throw httpError(400, 'Catégorie inconnue');
    res.json(await documentAlerts(scope));
  }));
}
