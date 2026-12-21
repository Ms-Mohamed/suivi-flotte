// Lignes types d'une facture de transport (modèle papier du client) — utilisées par l'API et l'interface.
import { kmFactures, num } from './doc.js';

export const UNITE_KM = 'KILOMETRAGE';
export const DEVISES = ['EUR', 'MAD'];
/** Frais habituels, dans l'ordre du modèle : la quantité porte le montant, le prix unitaire vaut 1 dans la devise de la facture (soit « taux » MAD). */
export const FRAIS_FACTURE = ['Subvention-Gasoil', 'PEAGE', 'SERVICEE-TMSA', 'FRAIS SERVICE KHL', 'VH TRANSPORT ASSISTANCE TANGER-MED'];

const jour = (d) => (d ? `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}` : '');
const lignesFrais = (tva, taux) => FRAIS_FACTURE.map((designation) => ({ designation, qte: 0, pu: taux, tva, unite: 'U' }));
const texteTrajet = ({ villes = '', charge = '', decharge = '', km = '' } = {}) => `${villes}\nDATE CHARGE-${charge}\nDATE DECHARGE-${decharge}\nKILOMETRAGE-${km}`.trim();

/** Nouvelle facture saisie à la main : toutes les lignes du modèle, à compléter. */
export function lignesModele(taux = 1, tva = 0) {
  return [{ designation: '', qte: 0, pu: taux, tva, unite: UNITE_KM }, ...lignesFrais(tva, taux), { designation: texteTrajet({ villes: 'Départ Arrivée' }), qte: 0, pu: 0, tva, unite: 'U' }];
}

/** Première ligne : immatriculations camion + remorque ; sans camion (sous-traitance), le libellé d'origine est gardé. */
function lignesTransport(m, lignes) {
  const plaques = [m.truck?.immatriculation, m.remorque].filter(Boolean).join(' ');
  return lignes.map((l, i) => (i ? l : { ...l, designation: plaques || l.designation, unite: l.unite === 'km' ? UNITE_KM : l.unite }));
}

function ligneTrajet(m) {
  const kmCamion = (m.trajets || []).reduce((s, t) => s + num(t.kmCamion), 0);
  return { designation: texteTrajet({ villes: [m.villeCharge, m.villeDecharge].filter(Boolean).join(' '), charge: jour(m.dateChargement || m.dateMission), decharge: jour(m.dateDechargement), km: kmCamion || kmFactures(m) || '' }),
    qte: 0, pu: 0, tva: m.tva, unite: 'U', missionId: String(m._id) };
}

/** Facture créée depuis des dossiers : transport, (autres lignes), frais habituels à compléter, puis le détail de chaque trajet. */
export function lignesFactureDossiers(missions, lignesDe, autres = [], taux = 1) {
  if (!missions.length) return autres;
  return [...missions.flatMap((m) => lignesTransport(m, lignesDe(m))), ...autres, ...lignesFrais(missions[0].tva, taux), ...missions.map(ligneTrajet)];
}

/** Référence imprimée : numéro(s) de dossier et marchandise. */
export const referenceDossiers = (missions) => missions.map((m) => [m.ref, m.marchandise].filter(Boolean).join(' ')).join(', ').slice(0, 80);
