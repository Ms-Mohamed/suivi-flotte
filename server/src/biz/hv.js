// HV Holland (commissionnaire) : transporteurs avec alarmes, dossiers prix de vente / prix d'achat / marge, documents, facture depuis le dossier.
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { r2 } from '../../../shared/doc.js';
import { mountCrud } from './crud.js';
import { wrap, httpError, isId, today, zDate, zDateOpt, zIdOpt, zMoney, zText } from './util.js';
import { Transporteur, HvDossier, DocumentAdmin, nextSeq } from './models.js';
import { rawUpload, storeUpload, sendStored, removeStored } from './files.js';
import { histo } from './commercial.js';

export const HV_DOCS = { facture: 'Facture', packing_list: 'Packing list', cmr: 'CMR', bl_ferry: 'BL ferry', bad: 'BAD', autre: 'Autre' };
const yearOf = (d) => Number((d || today()).slice(0, 4));
// Compteurs propres à HV Holland (clés distinctes de ceux de la société principale).
const hvNumber = async (prefix, year) => `${prefix}-${year}-${String(await nextSeq(`HVHOLLAND-${prefix}-${year}`)).padStart(3, '0')}`;

/** Prix de vente selon le mode (km × prix au km, forfait, ou services seuls) + services ; marge = vente − achat. */
export function hvTotals(b) {
  const services = r2((b.services || []).reduce((s, x) => s + (x.montant || 0), 0));
  const base = b.modeVente === 'km' ? r2((b.km || 0) * (b.prixKm || 0)) : b.modeVente === 'forfait' ? (b.forfait || 0) : 0;
  const prixVente = r2(base + services);
  return { prixVente, marge: r2(prixVente - (b.prixAchat || 0)) };
}

const carrierBody = z.object({
  nom: z.string().trim().min(1, 'Le nom est obligatoire').max(120), ice: zText(30), if: zText(30), rc: zText(30), adresse: zText(200), ville: zText(60), telephone: zText(40), email: zText(120), contact: zText(80), notes: zText(1000),
  actif: z.boolean().default(true), licence: zText(60), licenceExpiration: zDateOpt, assurance: zText(80), assuranceExpiration: zDateOpt,
});
const dossierBody = z.object({
  date: zDate, clientNom: z.string().trim().min(1, 'Le client est obligatoire').max(120), clientAdresse: zText(200), clientTva: zText(40), transporteur: zIdOpt,
  depart: zText(80), arrivee: zText(80), dateChargement: zDateOpt, dateLivraison: zDateOpt, marchandise: zText(120),
  modeVente: z.enum(['km', 'forfait', 'services']).default('forfait'), km: zMoney, prixKm: zMoney, forfait: zMoney,
  services: z.array(z.object({ libelle: z.string().trim().min(1).max(120), montant: zMoney })).max(30).default([]),
  prixAchat: zMoney, devise: z.enum(['EUR', 'MAD', 'USD']).default('EUR'), tva: z.number().min(0).max(100).default(0),
  statut: z.enum(['ouvert', 'annule']).default('ouvert'), observation: zText(1000),
});
const view = (d) => ({ ...d, documents: (d.documents || []).map(({ chemin, ...x }) => x) });

export function mountHv(r) {
  const canWrite = requireRole('saisie');
  mountCrud(r, {
    path: '/transporteurs', Model: Transporteur, body: carrierBody, sort: { nom: 1 }, filters: ['actif'], search: ['nom', 'licence', 'ville', 'telephone', 'email'],
    canDelete: async (d) => ((await HvDossier.exists({ transporteur: d._id })) ? 'Ce transporteur a des dossiers : désactivez-le plutôt' : null),
    onDelete: async (d) => { for (const doc of await DocumentAdmin.find({ transporteur: d._id })) { await removeStored(doc.fichier); await doc.deleteOne(); } },
  });

  mountCrud(r, {
    path: '/hv/dossiers', Model: HvDossier, body: dossierBody, populate: [{ path: 'transporteur', select: 'nom licence licenceExpiration assuranceExpiration' }],
    sort: { date: -1, createdAt: -1 }, dateField: 'date', filters: ['transporteur', 'statut'], refFilters: ['transporteur'], search: ['ref', 'clientNom', 'depart', 'arrivee', 'marchandise', 'transporteur.nom', 'facture.numero'],
    pre: async (b, req, existing) => {
      if (b.transporteur && !(await Transporteur.exists({ _id: b.transporteur }))) throw httpError(404, 'Transporteur introuvable');
      Object.assign(b, hvTotals(b));
      if (!existing) { b.ref = await hvNumber('HV', yearOf(b.date)); b.historique = [histo(req, 'creation', 'Dossier créé')]; }
    },
    post: async (d, req, before) => { if (before) await HvDossier.updateOne({ _id: d._id }, { $push: { historique: histo(req, 'modification', 'Dossier modifié') } }); },
    lock: (d) => (d.statut === 'facture' ? 'Dossier facturé : il ne peut plus être modifié' : null),
    canDelete: (d) => (d.statut === 'facture' ? 'Dossier facturé : il ne peut pas être supprimé' : null),
    onDelete: async (d) => { for (const f of d.documents || []) await removeStored(f); },
    view,
    summary: (docs) => {
      const live = docs.filter((d) => d.statut !== 'annule');
      const s = (k) => r2(live.reduce((a, d) => a + (d[k] || 0), 0));
      return { kpis: { total: docs.length, ouverts: docs.filter((d) => d.statut === 'ouvert').length, factures: docs.filter((d) => d.statut === 'facture').length, vente: s('prixVente'), achat: s('prixAchat'), marge: s('marge') } };
    },
  });

  const load = async (id) => { if (!isId(id)) throw httpError(400, 'Identifiant invalide'); const d = await HvDossier.findById(id); if (!d) throw httpError(404, 'Dossier introuvable'); return d; };
  const viewOne = async (id) => view(await HvDossier.findById(id).populate('transporteur', 'nom licence').lean());
  r.post('/hv/dossiers/:id/documents', canWrite, rawUpload, wrap(async (req, res) => {
    const type = String(req.query.type || ''); if (!HV_DOCS[type]) throw httpError(400, 'Type de document inconnu');
    const d = await load(req.params.id);
    if (d.documents.length >= 50) throw httpError(400, 'Maximum 50 documents par dossier');
    const f = await storeUpload(req, `hv-${d._id}`);
    d.documents.push({ ...f, type, at: new Date(), par: req.user.nom || req.user.email });
    d.historique.push(histo(req, 'document', `${HV_DOCS[type]} ajouté : ${f.nom}`)); await d.save();
    res.json(await viewOne(d._id));
  }));
  r.get('/hv/dossiers/:id/documents/:docId', wrap(async (req, res) => {
    const d = await load(req.params.id); const f = d.documents.id(req.params.docId); if (!f) throw httpError(404, 'Document introuvable');
    await sendStored(res, f);
  }));
  r.delete('/hv/dossiers/:id/documents/:docId', canWrite, wrap(async (req, res) => {
    const d = await load(req.params.id); const f = d.documents.id(req.params.docId); if (!f) throw httpError(404, 'Document introuvable');
    await removeStored(f); f.deleteOne(); d.historique.push(histo(req, 'document', `Document supprimé : ${f.nom}`)); await d.save();
    res.json({ ok: true });
  }));
  r.post('/hv/dossiers/:id/facturer', canWrite, wrap(async (req, res) => {
    const d = await load(req.params.id);
    if (d.statut === 'facture') throw httpError(409, `Dossier déjà facturé (${d.facture.numero})`);
    if (d.statut === 'annule') throw httpError(409, 'Dossier annulé');
    if (!(d.prixVente > 0)) throw httpError(400, 'Le prix de vente est nul');
    const ht = r2(d.prixVente); const tva = r2((ht * (d.tva || 0)) / 100);
    d.facture = { numero: await hvNumber('HVF', yearOf(today())), date: today(), montantHT: ht, montantTVA: tva, montantTTC: r2(ht + tva) };
    d.statut = 'facture'; d.historique.push(histo(req, 'facture', `Facture ${d.facture.numero} créée`)); await d.save();
    res.json(await viewOne(d._id));
  }));
}
