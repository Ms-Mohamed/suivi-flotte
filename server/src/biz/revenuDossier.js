// Revenu d'un dossier : le prix du dossier tant qu'il n'est pas facturé, puis le montant réel de sa facture émise (avoirs déduits).
import { Operation } from '../models.js';
import { CODE_VENTES } from '../../../shared/calc.js';
import { num, r2, revenuDossier } from '../../../shared/doc.js';
import { Avoir, Facture, Location, Mission } from './models.js';
import { CODE_FRAIS_CHAUFFEUR } from './coutsCamion.js';

/** Dossier interne terminé → recette (et anciennes charges) sur son camion. */
export async function syncMission(m) {
  await Operation.deleteMany({ 'meta.missionId': String(m._id) });
  if (m.type !== 'interne' || !m.truck || m.statut !== 'terminee') return;
  const date = m.dateMission, month = date.slice(0, 7), voyage = `${m.ref} ${m.villeCharge}${m.villeDecharge ? `–${m.villeDecharge}` : ''}`.trim();
  const base = { truck: m.truck, date, month, voyage, createdBy: 'Mission', kind: 'voyage', meta: { missionId: String(m._id), ref: m.ref }, historique: [{ at: new Date(), par: 'Mission', action: 'creation' }] };
  const kmCamion = (m.trajets || []).reduce((s, t) => s + (t.kmCamion || 0), 0), revenu = revenuDossier(m);
  // Les dépenses du chauffeur restent sur le dossier : elles n'ont rien à voir avec le résultat du camion.
  const charges = (m.charges || []).filter((c) => c.montant > 0 && c.code !== CODE_FRAIS_CHAUFFEUR);
  const docs = [
    ...(revenu > 0 ? [{ ...base, code: CODE_VENTES, montant: revenu, km: kmCamion || m.distance || 0, note: m.marchandise || '' }] : []),
    ...charges.map((c) => ({ ...base, code: c.code, montant: c.montant, km: 0, note: c.note || '' })),
  ];
  if (docs.length) await Operation.insertMany(docs);
}

const somme = (list, f) => list.reduce((s, x) => s + f(x), 0);
const montantLigne = (l) => r2(num(l.qte) * num(l.pu));

/**
 * Partage le HT d'une facture entre ses dossiers (fonction pure) : ses propres lignes, plus une part des lignes communes
 * (gasoil, péage, frais…) au prorata ; la remise et les avoirs réduisent tout le monde. Les locations gardent leur montant.
 */
export function repartirFacture({ facture, missions, locations = [], avoirsHT = 0 }) {
  const lignes = facture.lignes || [], brut = somme(lignes, montantLigne) + somme(facture.fraisSupp || [], (f) => num(f.montant));
  if (!missions.length) return [];
  const coef = brut > 0 ? Math.max(0, facture.totalHT - avoirsHT) / brut : 0;
  const directes = missions.map((m) => somme(lignes.filter((l) => l.missionId === String(m._id)), montantLigne));
  const loc = somme(locations, (x) => somme(lignes.filter((l) => l.locationId === String(x._id)), montantLigne) || num(x.totalHT));
  const totalDirect = somme(directes, (v) => v), communs = Math.max(0, brut - totalDirect - loc);
  const prix = missions.map((m) => num(m.totalHT)), totalPrix = somme(prix, (v) => v);
  const poids = missions.map((_, i) => (totalDirect > 0 ? directes[i] / totalDirect : totalPrix > 0 ? prix[i] / totalPrix : 1 / missions.length));
  const total = r2((totalDirect + communs) * coef);
  const parts = missions.map((_, i) => r2((directes[i] + communs * poids[i]) * coef));
  const ecart = r2(total - somme(parts, (v) => v));   // arrondis : portés par le dernier dossier
  return missions.map((m, i) => ({ mission: m, montant: r2(parts[i] + (i === missions.length - 1 ? ecart : 0)) }));
}

/** Reporte le montant de la facture sur ses dossiers et leurs camions ; une facture non émise (brouillon, annulée) rend au dossier son propre prix. */
export async function majRevenusFacture(factureId) {
  const f = await Facture.findById(factureId).lean(); if (!f?.missions?.length) return;
  const missions = await Mission.find({ _id: { $in: f.missions } }).lean();
  const emise = f.statut === 'emise';
  const [avoirs, locations] = emise ? await Promise.all([Avoir.find({ facture: f._id }).lean(), Location.find({ _id: { $in: f.locations || [] } }).lean()]) : [[], []];
  const parts = emise ? repartirFacture({ facture: f, missions, locations, avoirsHT: somme(avoirs, (a) => num(a.totalHT)) })
    : missions.filter((m) => !m.facture || String(m.facture) === String(f._id)).map((mission) => ({ mission, montant: null }));
  for (const { mission, montant } of parts) {
    // Écrit seulement si le montant change : deux requêtes simultanées ne créent pas deux fois la recette.
    const maj = await Mission.findOneAndUpdate({ _id: mission._id, montantFacture: { $ne: montant } }, { $set: { montantFacture: montant } }, { new: true }).lean();
    if (maj) await syncMission(maj);
  }
}

/** Au démarrage : factures émises avant cette règle, dont le montant n'a jamais été reporté sur les dossiers. */
export async function rattraperRevenusFactures() {
  const ids = await Mission.distinct('facture', { facture: { $ne: null }, montantFacture: null });
  for (const { _id } of await Facture.find({ _id: { $in: ids }, statut: 'emise' }, { _id: 1 }).lean()) await majRevenusFacture(_id);
}
