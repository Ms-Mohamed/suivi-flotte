// Liens entre modules : une saisie alimente tous les endroits où elle a un sens.
//  - relevé carburant / péage importé → un achat chez le fournisseur (menu Achats), réglé plus tard en texte libre ;
//  - intervention de maintenance payée en espèces → sortie de caisse ;
//  - dépense rattachée à un camion (pneus, réparations) → historique Maintenance du camion.
import { Operation, Truck } from '../models.js';
import { Fournisseur, Achat, PaiementFournisseur, Depense, nextNumber } from './models.js';
import { applyTotals, syncCaisse } from './commercial.js';
import { recomputeAchat } from './achats.js';
import { r2 } from '../../../shared/doc.js';

const PRODUIT_LABEL = { diesel: 'Gasoil', adblue: 'AdBlue', peage: 'Péage' };

/** Une ligne d'achat par camion et par produit (gasoil / AdBlue / péage), montants en MAD hors TVA. */
async function buildLignes(ops) {
  const trucks = new Map((await Truck.find({ _id: { $in: [...new Set(ops.map((o) => String(o.truck)))] } }, { immatriculation: 1 }).lean()).map((t) => [String(t._id), t.immatriculation]));
  const groups = new Map();
  for (const o of ops) {
    const produit = o.meta?.produit || 'diesel'; const k = `${o.truck}|${produit}`;
    const g = groups.get(k) || { plate: trucks.get(String(o.truck)) || '?', produit, montant: 0, litres: 0, n: 0 };
    g.montant += o.montant; g.litres += o.meta?.litres || 0; g.n += 1; groups.set(k, g);
  }
  return [...groups.values()].sort((a, b) => a.plate.localeCompare(b.plate) || a.produit.localeCompare(b.produit))
    .map((g) => ({ designation: `${PRODUIT_LABEL[g.produit] || g.produit} — ${g.plate}${g.litres ? ` (${r2(g.litres)} L)` : ''}`, qte: 1, pu: r2(g.montant), tva: 0, unite: 'lot' }));
}

/** Crée l'achat du relevé importé (fournisseur trouvé ou créé) et lie chaque opération à cet achat. */
export async function createAchatForImport(ops, { fournisseurNom, filename }) {
  if (!ops.length) return null;
  const nom = fournisseurNom.trim();
  const f = (await Fournisseur.findOne({ nom: new RegExp(`^${nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })) || (await Fournisseur.create({ nom }));
  const date = ops.map((o) => o.date).sort().at(-1);
  const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + (f.delaiPaiement ?? 30));
  const body = { lignes: await buildLignes(ops), fraisSupp: [], remisePct: 0 };
  applyTotals(body);
  const a = await Achat.create({ ...body, numero: await nextNumber('ACH', Number(date.slice(0, 4))), numeroFournisseur: String(filename || '').replace(/\.[^.]+$/, '').slice(0, 60), fournisseur: f._id, date,
    echeance: d.toISOString().slice(0, 10), statut: 'validee', observation: `Import automatique carburant / péages — ${ops.length} ligne(s)` });
  await Operation.updateMany({ _id: { $in: ops.map((o) => o._id) } }, { $set: { 'meta.achatId': String(a._id), 'meta.achatNumero': a.numero } });
  await recomputeAchat(a._id);
  return { id: String(a._id), numero: a.numero, totalTTC: a.totalTTC };
}

/** Après modification ou suppression d'une opération importée : l'achat reprend les montants à jour (annulé s'il n'en reste aucune et qu'il n'a pas de paiement). */
export async function resyncAchat(achatId) {
  if (!achatId) return;
  const a = await Achat.findById(achatId); if (!a) return;
  const ops = await Operation.find({ 'meta.achatId': String(achatId), supprime: { $ne: true } }).lean();
  if (!ops.length) { if (!(await PaiementFournisseur.exists({ achat: a._id }))) { a.statut = 'annulee'; await a.save(); } return; }
  if (a.statut === 'annulee') a.statut = 'validee';
  const body = { lignes: await buildLignes(ops), fraisSupp: [], remisePct: 0 }; applyTotals(body);
  Object.assign(a, body); await a.save(); await recomputeAchat(a._id);
}

/** Intervention de maintenance : sortie de caisse seulement si elle est payée en espèces (et pas supprimée). */
export async function syncEntretienCaisse(o) {
  const mode = !o.supprime && o.kind === 'entretien' ? o.meta?.mode || '' : '';
  const t = mode ? await Truck.findById(o.truck, { immatriculation: 1 }).lean() : null;
  await syncCaisse('entretien', o._id, { date: o.date, sens: 'sortie', montant: o.montant, mode,
    libelle: `Entretien ${o.meta?.categorie || ''}${o.meta?.garage ? ` — ${o.meta.garage}` : ''} (${t?.immatriculation || ''})`.replace(/\s+/g, ' ').trim() });
}

const DEPENSE_ENTRETIEN = { Pneumatiques: 'pneus', 'Réparations': 'autre' };
/** Dépenses rattachées à un camion (pneus, réparations) présentées comme des interventions de maintenance, en lecture seule. */
export async function depensesEntretien() {
  const deps = await Depense.find({ truck: { $ne: null }, categorie: { $in: Object.keys(DEPENSE_ENTRETIEN) } }).populate('fournisseur', 'nom').lean();
  return deps.map((d) => ({ _id: d._id, truck: d.truck, date: d.date, month: d.date.slice(0, 7), montant: d.montant, note: d.libelle, kind: 'entretien', code: d.categorie === 'Pneumatiques' ? '61222000' : '61330000',
    meta: { type: 'curative', categorie: DEPENSE_ENTRETIEN[d.categorie], garage: d.fournisseur?.nom || '', description: d.libelle, depenseId: String(d._id), mode: d.mode }, historique: [] }));
}
