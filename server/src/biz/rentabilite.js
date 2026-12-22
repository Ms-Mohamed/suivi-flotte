// « Rentabilité » : marge par dossier et par client, résultat par camion, et résultat global (toutes les recettes − tous les coûts).
import { Truck, Operation, getSettings } from '../models.js';
import { PLAN, CODE_GAZOLE, addMonths } from '../../../shared/calc.js';
import { r2, revenuDossier } from '../../../shared/doc.js';
import { wrap, plain, today } from './util.js';
import { Mission } from './models.js';
import { dayRange } from './dossiers.js';
import { coutsGlobaux } from './coutsGlobal.js';
import { SANS_FRAIS_CHAUFFEUR, coutsPourResultat, lignesFichesMensuelles } from './coutsCamion.js';

const PRODUITS = new Set(PLAN.produits.map((p) => p.code));
const ENTRETIEN = new Set(['61222000', '61330000']);
const MOIS_MAX = 120;
const somme = (list, k) => r2(list.reduce((s, x) => s + x[k], 0));
const pct = (marge, revenu) => (revenu ? r2((marge / revenu) * 100) : 0);
const moisDe = (from, to) => { const l = []; for (let m = from.slice(0, 7); m <= to.slice(0, 7) && l.length < MOIS_MAX; m = addMonths(m, 1)) l.push(m); return l; };

function parMission(missions) {
  return missions.map((m) => {
    const fini = m.statut === 'terminee', revenu = fini ? revenuDossier(m) : 0, cout = fini ? r2(m.coutTotal) : 0;
    return { id: String(m._id), ref: m.ref, date: m.dateMission, client: m.client?.nom || '—', clientId: String(m.client?._id), type: m.type, truck: m.truck?.immatriculation || m.sousTraitant?.nom || '—', statut: m.statut,
      revenu, cout, marge: r2(revenu - cout), taux: pct(revenu - cout, revenu), montantPrevu: m.totalHT };
  }).sort((a, b) => a.marge - b.marge);
}

function parClient(lignes) {
  const ids = [...new Set(lignes.map((l) => l.clientId))];
  return ids.map((id) => {
    const l = lignes.filter((x) => x.clientId === id), revenu = somme(l, 'revenu'), cout = somme(l, 'cout');
    return { client: l[0].client, missions: l.length, revenu, cout, marge: r2(revenu - cout), taux: pct(revenu - cout, revenu) };
  }).sort((a, b) => b.revenu - a.revenu);
}

/** Résultat par camion : opérations datées + fiches mensuelles + dépenses et pannes rattachées au camion. */
function parVehicule(trucks, lignes, finies) {
  return trucks.map((t) => {
    const id = String(t._id), l = lignes.filter((x) => String(x.truck) === id);
    const produits = somme(l.filter((x) => PRODUITS.has(x.code)), 'montant'), charges = somme(l.filter((x) => !PRODUITS.has(x.code)), 'montant');
    return { id, immatriculation: t.immatriculation, produits, charges, gasoil: somme(l.filter((x) => x.code === CODE_GAZOLE), 'montant'), maintenance: somme(l.filter((x) => ENTRETIEN.has(x.code)), 'montant'),
      km: r2(l.reduce((s, x) => s + (x.km || 0), 0)), missions: finies.filter((m) => String(m.truck?._id) === id).length, net: r2(produits - charges), taux: pct(produits - charges, produits) };
  }).filter((t) => t.produits || t.charges).sort((a, b) => a.net - b.net);
}

export function mountRentabilite(r) {
  r.get('/rentabilite', wrap(async (req, res) => {
    dayRange(req.query);   // valide les dates
    const from = req.query.from || `${today().slice(0, 4)}-01-01`, to = req.query.to || today();
    const months = moisDe(from, to), settings = plain(await getSettings());
    const [missions, ops, trucks, fiches, autres, couts] = await Promise.all([
      Mission.find({ dateMission: { $gte: from, $lte: to }, statut: { $nin: ['brouillon', 'annulee'] } }, { historique: 0, documents: 0 }).populate('client', 'nom').populate('truck', 'immatriculation').populate('sousTraitant', 'nom').lean(),
      Operation.find({ ...SANS_FRAIS_CHAUFFEUR, date: { $gte: from, $lte: to }, supprime: { $ne: true } }, { historique: 0 }).lean(), Truck.find({}).lean(),
      lignesFichesMensuelles(months, settings), coutsPourResultat({ from, to }), coutsGlobaux({ from, to, months }),
    ]);
    const finies = missions.filter((m) => m.statut === 'terminee'), lignes = parMission(missions);
    // Les recettes des dossiers terminés sont recopiées sur les camions (meta.missionId) : elles ne sont pas reprises ici.
    const autresRecettes = somme([...ops.filter((o) => !o.meta?.missionId), ...fiches].filter((o) => PRODUITS.has(o.code)), 'montant');
    const revenu = somme(lignes, 'revenu'), recettes = r2(revenu + autresRecettes), coutsTotal = couts.totals.total, profit = r2(recettes - coutsTotal);
    const nb = (statut) => missions.filter((m) => m.statut === statut).length;
    res.json({ from, to,
      kpis: { revenu, autresRecettes, recettes, coutMissions: somme(lignes, 'cout'), coutsTotal, profit, taux: pct(profit, recettes),
        nbMissions: finies.length, enCours: nb('en_cours'), planifiees: nb('planifiee'), perte: lignes.filter((m) => m.marge < 0 && m.revenu > 0).length },
      parMission: lignes, parClient: parClient(lignes.filter((l) => l.statut === 'terminee')), parVehicule: parVehicule(trucks, [...ops, ...fiches, ...autres], finies) });
  }));
}
