// Coûts d'un camion saisis ailleurs que dans les opérations : dépenses rattachées au camion et pannes chiffrées.
// Présentés comme des opérations (jamais enregistrés) pour que tous les résultats par camion les comptent de la même façon.
import { Entry, Operation, getSettings } from '../models.js';
import { PLAN, OPS_CODES, montantBase, isOpsMonth } from '../../../shared/calc.js';
import { Depense, Panne } from './models.js';

const CODE_MAINTENANCE = '61330000', CODE_PNEUS = '61222000';
const DEPENSE_COMPTE = { Pneumatiques: CODE_PNEUS, 'Réparations': CODE_MAINTENANCE, 'Carburant (divers)': '61221000', 'Péages': '61420000', Assurance: '61340000', 'Taxes & vignettes': '61610000' };
/** Dépenses du chauffeur (hôtel, repas, déplacement) : jamais dans les chiffres d'un camion, même si la dépense cite le camion. */
export const DEPENSE_CHAUFFEUR = 'Frais de déplacement';
export const CODE_FRAIS_CHAUFFEUR = '61430000';
/** Filtre des opérations camion : écarte les dépenses chauffeur que les anciennes versions recopiaient des dossiers. */
export const SANS_FRAIS_CHAUFFEUR = { $nor: [{ code: CODE_FRAIS_CHAUFFEUR, 'meta.missionId': { $exists: true } }] };
const VARIABLES = new Set(OPS_CODES);
const PRODUITS = new Set(PLAN.produits.map((p) => p.code));
export const JOURS_PANNE = 30;
const joursEntre = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

/** Vrai si la réparation de cette panne est déjà dans les coûts d'entretien (même camion, même montant, à 30 jours près). */
export const panneDejaComptee = (p, entretien) => entretien.some((x) => String(x.truck) === String(p.truck) && Math.abs(x.montant - p.cout) < 0.01 && joursEntre(x.date, p.date) <= JOURS_PANNE);

/** Fonction pure. `autre` : dépense sans compte dédié (rangée en maintenance dans le résultat, en « autres » dans les coûts). */
export function lignesHorsOperations({ depenses = [], pannes = [], ops = [] }) {
  const base = (x, montant, code) => ({ truck: x.truck, date: x.date, month: x.date.slice(0, 7), montant, code, km: 0 });
  const deps = depenses.filter((d) => d.truck && d.montant > 0 && d.categorie !== DEPENSE_CHAUFFEUR).map((d) => ({ ...base(d, d.montant, DEPENSE_COMPTE[d.categorie] || CODE_MAINTENANCE), autre: !DEPENSE_COMPTE[d.categorie] }));
  const entretien = [...ops, ...deps].filter((o) => o.code === CODE_MAINTENANCE || o.code === CODE_PNEUS);
  return [...deps, ...pannes.filter((p) => p.truck && p.cout > 0 && !panneDejaComptee(p, entretien)).map((p) => base(p, p.cout, CODE_MAINTENANCE))];
}

/** Dépenses et pannes des camions entre deux dates (facultatives), pour un camion ou toute la flotte. */
export async function coutsHorsOperations({ truck, from = '0000-01-01', to = '9999-12-31' } = {}) {
  const date = { $gte: from, $lte: to }, camion = truck ? truck : { $ne: null };
  const [depenses, pannes] = await Promise.all([Depense.find({ truck: camion, date }).lean(), Panne.find({ truck: camion, date, cout: { $gt: 0 } }).lean()]);
  if (!pannes.length) return lignesHorsOperations({ depenses });
  const camions = pannes.map((p) => p.truck);
  const [ops, voisines] = await Promise.all([
    Operation.find({ truck: { $in: camions }, code: { $in: [CODE_MAINTENANCE, CODE_PNEUS] }, supprime: { $ne: true } }, { truck: 1, date: 1, code: 1, montant: 1 }).lean(),
    Depense.find({ truck: { $in: camions }, categorie: { $in: ['Réparations', 'Pneumatiques'] } }, { truck: 1, date: 1, montant: 1 }).lean(),   // réparation payée juste avant ou après la période
  ]);
  return lignesHorsOperations({ depenses, pannes, ops: [...ops, ...voisines.map((d) => ({ ...d, code: CODE_MAINTENANCE }))] });
}

/**
 * Celles qui s'ajoutent au résultat du camion : comptes variables seulement (assurance, taxe… viennent de la fiche mensuelle),
 * et pas les mois d'avant la bascule, dont la fiche contient déjà les totaux du mois.
 */
export async function coutsPourResultat(periode) {
  const { dateBascule } = await getSettings();
  return (await coutsHorsOperations(periode)).filter((o) => VARIABLES.has(o.code) && (!dateBascule || o.month >= dateBascule));
}

/** Montants des fiches mensuelles, compte par compte, sans ceux que les opérations datées remplacent. */
export async function lignesFichesMensuelles(months, settings) {
  const entries = await Entry.find({ month: { $in: months } }).lean();
  const comptes = [...PRODUITS, ...PLAN.charges.flatMap((g) => g.comptes.map((c) => c.code))];
  return entries.flatMap((e) => comptes.filter((code) => !(VARIABLES.has(code) && isOpsMonth(e.month, settings)))
    .map((code) => ({ truck: e.truck, month: e.month, code, montant: montantBase(e, code), km: 0 })).filter((l) => l.montant));
}
