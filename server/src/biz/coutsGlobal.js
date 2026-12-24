// « Administration › all costs » : le journal de TOUS les coûts du projet, une ligne par coût, chacun compté une seule fois.
import { Truck, Entry, Operation, getSettings } from '../models.js';
import { PLAN, montantBase, isOpsMonth, OPS_CODES, addMonths, localDate } from '../../../shared/calc.js';
import { r2 } from '../../../shared/doc.js';
import { ACTIONS_DEPENSE, estDepense } from '../../../shared/depense.js';
import { Achat, Bulletin, Caisse, Depense, DriverLog, Employe, Mission, Panne, TmsaAction } from './models.js';
import { deplacementsDuMois } from './salaireChauffeur.js';
import { DEPENSE_CHAUFFEUR, panneDejaComptee } from './coutsCamion.js';

export const CATEGORIES_COUTS = ['maintenance', 'pneus', 'carburant', 'peage', 'trucks', 'deplacement', 'salary', 'shipments', 'achats', 'office'];
const CODE_CATEGORIE = { 61221000: 'carburant', 61222000: 'pneus', 61330000: 'maintenance', 61420000: 'peage', 61430000: 'deplacement', 61710000: 'salary', 61740000: 'salary' };   // les autres comptes de charge : « trucks »
const DEPENSE_CATEGORIE = { 'Réparations': 'maintenance', Pneumatiques: 'pneus', 'Carburant (divers)': 'carburant', 'Péages': 'peage', [DEPENSE_CHAUFFEUR]: 'deplacement' };
const COMPTES = new Map(PLAN.charges.flatMap((g) => g.comptes).map((c) => [c.code, c.label]));
const VARIABLES = new Set(OPS_CODES);
/** Sorties de caisse saisies à la main qui déplacent de l'argent sans être un coût (dépôt en banque, avance). */
const PAS_UN_COUT = /banque|bank|versement|d[ée]p[ôo]t|deposit|avance|advance|allowance/i;

const codeCategorie = (code) => CODE_CATEGORIE[code] || 'trucks';
const enMad = (l, taux) => (l.data?.montantMad > 0 ? l.data.montantMad : r2((l.montant || 0) * (String(l.data?.devise).toLowerCase() === 'eur' ? taux : 1)));

/** Coûts d'un dossier. Ses opérations camion générées (meta.missionId) ne sont pas relues : elles recopient ces montants. */
function lignesDossier(m) {
  const base = { source: 'dossier', dossierId: String(m._id) }, titre = `${m.ref}${m.client?.nom ? ` — ${m.client.nom}` : ''}`;
  return [
    { ...base, categorie: 'shipments', date: m.dateMission, libelle: titre, detail: 'Sous-traitant', montant: m.coutST },
    ...(m.charges || []).map((c) => ({ ...base, categorie: codeCategorie(c.code), date: m.dateMission, libelle: titre, detail: c.note || COMPTES.get(c.code) || '', montant: c.montant })),
    ...(m.fraisDossier || []).map((f) => ({ ...base, categorie: 'shipments', date: f.date || m.dateMission, libelle: titre, detail: [f.categorie, f.note].filter(Boolean).join(' — '), montant: f.montant })),
    ...(m.trajets || []).map((t) => ({ ...base, categorie: 'deplacement', date: t.dateDepart || m.dateMission, libelle: [m.ref, t.chauffeur?.nom].filter(Boolean).join(' — '), detail: [t.depart, t.arrivee].filter(Boolean).join(' → '), montant: t.depensesChauffeur })),
  ];
}

/** Fiches mensuelles des camions ; les salaires de la fiche ne comptent pas pour un mois qui a déjà des bulletins de paie. */
function lignesFiches(entries, plaque, settings, moisPayes) {
  return entries.flatMap((e) => [...COMPTES].filter(([code]) => !(VARIABLES.has(code) && isOpsMonth(e.month, settings)) && !(codeCategorie(code) === 'salary' && moisPayes.has(e.month)))
    .map(([code, label]) => ({ source: 'fiche', categorie: codeCategorie(code), date: e.month, libelle: plaque(e.truck), detail: label, montant: montantBase(e, code) })));
}

/** Pannes chiffrées, sauf si la même réparation (même camion, même montant, à 30 jours près) est déjà dans les coûts d'entretien. */
function lignesPannes(pannes, entretien, plaque) {
  return pannes.filter((p) => p.cout > 0 && !panneDejaComptee(p, entretien)).map((p) => ({ source: 'panne', categorie: 'maintenance', date: p.date, libelle: plaque(p.truck), detail: `Panne : ${p.description}`, montant: p.cout }));
}

/** Assemble toutes les lignes (fonction pure). Toutes les listes sont brutes ; le tri par période se fait ici. */
export function assemblerCouts({ trucks = [], entries = [], ops = [], depenses = [], missions = [], bulletins = [], achats = [], pannes = [], tmsa = [], caisse = [], logs = [], joursPaie = [], settings = {} }, { from, to }) {
  const plaques = new Map(trucks.map((t) => [String(t._id), t.immatriculation])); const plaque = (id) => plaques.get(String(id?._id ?? id)) || '';
  const taux = Number(settings.tauxEurMad) || 10.8;
  const moisPayes = new Set(bulletins.map((b) => b.periode));
  const charges = ops.filter((o) => !o.supprime && COMPTES.has(o.code));
  const achatsImportes = new Set(charges.map((o) => o.meta?.achatId).filter(Boolean));   // relevés carburant : déjà comptés plein par plein
  const fiches = lignesFiches(entries, plaque, settings, moisPayes);
  const moisSalairesFiche = new Set(fiches.filter((l) => l.categorie === 'salary' && l.montant > 0).map((l) => l.date));
  const entretien = [...charges.filter((o) => ['maintenance', 'pneus'].includes(codeCategorie(o.code))), ...depenses.filter((d) => d.truck && ['maintenance', 'pneus'].includes(DEPENSE_CATEGORIE[d.categorie]))];
  const toutes = [
    ...fiches,
    ...charges.filter((o) => !o.meta?.missionId).map((o) => ({ source: o.kind === 'entretien' ? 'maintenance' : o.kind === 'plein' ? 'gasoil' : 'operation', categorie: codeCategorie(o.code), date: o.date, libelle: plaque(o.truck), detail: o.meta?.description || o.note || COMPTES.get(o.code), montant: o.montant })),
    ...depenses.map((d) => ({ source: 'depense', categorie: DEPENSE_CATEGORIE[d.categorie] || (d.truck ? 'trucks' : 'office'), date: d.date, libelle: [plaque(d.truck), d.libelle].filter(Boolean).join(' — '), detail: d.categorie, montant: d.montant })),
    ...missions.filter((m) => !['annulee', 'brouillon'].includes(m.statut)).flatMap(lignesDossier),
    ...logs.filter((l) => estDepense(l) && l.valide && !l.data?.imputeDossier).map((l) => ({ source: 'chauffeur', categorie: 'deplacement', date: l.date, libelle: l.employe?.nom || '', detail: [l.data?.genre || (l.action === 'deplacement' ? `Déplacement ${l.data?.de || ''} → ${l.data?.vers || ''}` : ''), l.note].filter(Boolean).join(' — '), montant: enMad(l, taux) })),
    ...bulletins.map((b) => ({ source: 'paie', categorie: 'salary', date: b.periode, libelle: b.employe?.nom || '', detail: b.statut === 'brouillon' ? 'Bulletin non validé' : 'Bulletin de paie', montant: r2(b.brut + (b.indemnites || 0)) })),
    ...joursPaie.filter((j) => !moisSalairesFiche.has(j.date)).map((j) => ({ source: 'jours', categorie: 'salary', ...j })),
    ...achats.filter((a) => a.statut === 'validee' && !achatsImportes.has(String(a._id))).map((a) => ({ source: 'achat', categorie: 'achats', date: a.date, libelle: [a.numero, a.fournisseur?.nom].filter(Boolean).join(' — '), detail: (a.lignes || []).map((l) => l.designation).filter(Boolean).slice(0, 3).join(', '), montant: a.totalHT })),
    ...lignesPannes(pannes, entretien, plaque),
    ...tmsa.map((t) => ({ source: 'tmsa', categorie: 'office', date: t.date, libelle: `TMSA${t.mission?.ref ? ` — ${t.mission.ref}` : ''}`, detail: t.description || t.type, montant: t.cout })),
    ...caisse.filter((c) => c.sens === 'sortie' && c.source === 'manuel' && !PAS_UN_COUT.test(`${c.libelle} ${c.categorie}`)).map((c) => ({ source: 'caisse', categorie: 'office', date: c.date, libelle: c.libelle, detail: c.categorie || '', montant: c.montant })),
  ];
  const dansPeriode = (d) => !!d && (d.length === 7 ? d >= from.slice(0, 7) && d <= to.slice(0, 7) : d >= from && d <= to);
  const retenues = toutes.filter((l) => l.montant > 0 && dansPeriode(l.date)).sort((a, b) => b.date.localeCompare(a.date));
  const lignes = Object.fromEntries(CATEGORIES_COUTS.map((c) => [c, retenues.filter((l) => l.categorie === c)]));
  const somme = (list) => r2(list.reduce((s, l) => s + l.montant, 0));
  const attente = logs.filter((l) => !l.valide && (estDepense(l) || l.type === 'plein') && l.montant > 0 && dansPeriode(l.date));
  return { totals: { ...Object.fromEntries(CATEGORIES_COUTS.map((c) => [c, somme(lignes[c])])), total: somme(retenues) }, lignes, attente: { nb: attente.length, montant: r2(attente.reduce((s, l) => s + enMad(l, taux), 0)) } };
}

/** Jours de déplacement déjà dus aux chauffeurs qui n'ont pas encore de bulletin pour le mois. */
async function joursSansBulletin(months, bulletins, { from, to }) {
  const emps = await Employe.find({ poste: { $regex: 'chauffeur|driver', $options: 'i' } }, { nom: 1 }).lean();
  if (!emps.length) return [];
  const faits = new Set(bulletins.map((b) => `${b.employe?._id ?? b.employe}|${b.periode}`));
  const parMois = await Promise.all(months.map(async (mois) => {
    const restants = emps.filter((e) => !faits.has(`${e._id}|${mois}`)); if (!restants.length) return [];
    const paies = await deplacementsDuMois(restants.map((e) => e._id), mois);
    return restants.flatMap((e) => {
      const { jours, tarifs } = paies.get(String(e._id)); const n = (z) => jours.filter((j) => j.zone === z && j.date >= from && j.date <= to).length;
      const maroc = n('maroc'), etranger = n('etranger');
      return maroc + etranger ? [{ date: mois, libelle: e.nom, detail: `${maroc} j Maroc, ${etranger} j étranger (sans bulletin)`, montant: r2(maroc * tarifs.jourMarocMad + etranger * tarifs.jourEtrangerEur * tarifs.taux) }] : [];
    });
  }));
  return parMois.flat();
}

const MOIS_MAX_JOURS = 24;   // au-delà, les jours sans bulletin des mois anciens ne sont plus recalculés
/** Charge les données de la période et assemble le journal. */
export async function coutsGlobaux({ from, to, months }) {
  const jour = { $gte: from, $lte: to }, mois = { $in: months };
  const recul = `${addMonths(months[0], -2)}-01`, avance = `${addMonths(months[months.length - 1], 2)}-31`;   // rapprochement pannes / relevés importés
  const [trucks, entries, ops, depenses, missions, bulletins, achats, pannes, tmsa, caisse, logs, settings] = await Promise.all([
    Truck.find({}, { immatriculation: 1 }).lean(), Entry.find({ month: mois }).lean(), Operation.find({ date: { $gte: recul, $lte: avance }, supprime: { $ne: true } }, { historique: 0 }).lean(),
    Depense.find({ date: { $gte: recul, $lte: avance } }).lean(),
    Mission.find({ statut: { $nin: ['annulee', 'brouillon'] } }, { historique: 0, documents: 0 }).populate('client', 'nom').populate('trajets.chauffeur', 'nom').lean(),
    Bulletin.find({ periode: mois }).populate('employe', 'nom').lean(), Achat.find({ statut: 'validee', date: jour }).populate('fournisseur', 'nom').lean(),
    Panne.find({ date: jour, cout: { $gt: 0 } }).lean(), TmsaAction.find({ date: jour, cout: { $gt: 0 } }).populate('mission', 'ref').lean(),
    Caisse.find({ date: jour, sens: 'sortie', source: 'manuel' }).lean(),
    DriverLog.find({ date: jour, montant: { $gt: 0 }, $or: [{ type: 'plein' }, { action: { $in: ACTIONS_DEPENSE } }] }, { photos: 0 }).populate('employe', 'nom').lean(), getSettings(),
  ]);
  const passes = months.filter((m) => m <= localDate().slice(0, 7));
  const joursPaie = await joursSansBulletin(passes.slice(-MOIS_MAX_JOURS), bulletins, { from, to });
  const s = settings?.toObject ? settings.toObject({ minimize: false }) : settings;
  const avecPaie = new Set(bulletins.map((b) => b.periode));
  return { ...assemblerCouts({ trucks, entries, ops, depenses, missions, bulletins, achats, pannes, tmsa, caisse, logs, joursPaie, settings: s }, { from, to }), moisSansPaie: passes.filter((m) => !avecPaie.has(m)) };
}
