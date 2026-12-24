// Paie des chauffeurs en déplacement : jours comptés sur les dossiers, au tarif Maroc (MAD / jour) ou étranger (EUR / jour).
// Fonctions pures, utilisées par l'API (paie, application mobile) et l'interface.
import { num, r2 } from './doc.js';

export const TARIFS_JOUR = { jourMarocMad: 200, jourEtrangerEur: 30 };
export const PRIX_KM_CLIENT_EUR = 12;
export const ZONES = ['maroc', 'etranger'];
/** Type de chauffeur choisi sur un trajet : national, international, ou les deux (part du Maroc et finit à l'étranger). */
export const TYPES_CHAUFFEUR = [...ZONES, 'mixte'];
/** Au-delà, un dossier est signalé au bureau (dossier oublié « en cours » ?). */
export const DOSSIER_LONG_JOURS = 14;

const VILLES_MAROC = ['tanger', 'tangier', 'tanja', 'casa', 'rabat', 'sale', 'kenitra', 'fes', 'fez', 'meknes', 'marrakech', 'agadir', 'ait melloul', 'oujda', 'nador', 'tetouan', 'larache', 'ksar el kebir', 'asilah', 'mohammedia',
  'el jadida', 'jorf lasfar', 'safi', 'settat', 'berrechid', 'bouskoura', 'nouaceur', 'khouribga', 'beni mellal', 'taza', 'berkane', 'al hoceima', 'chefchaouen', 'essaouira', 'taroudant', 'ouarzazate', 'errachidia', 'laayoune', 'dakhla',
  'guelmim', 'tiznit', 'temara', 'skhirat', 'khemisset', 'sidi kacem', 'sidi slimane', 'fnideq', 'mdiq', 'melloussa', 'gzenaya', 'ksar sghir', 'maroc', 'morocco'];
const simple = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const auMaroc = (ville) => { const v = ` ${simple(ville)} `; return v.trim() === '' || VILLES_MAROC.some((m) => v.includes(` ${m} `) || (m === 'casa' && v.includes(' casablanca '))); };
/** Zone payée d'un trajet : choisie au bureau, sinon déduite des villes (une ville hors du Maroc suffit pour « étranger »). « mixte » : étranger, affiné jour par jour avec les relevés du téléphone. */
export const zoneTrajet = (t = {}) => (t.zone === 'mixte' ? 'etranger' : ZONES.includes(t.zone) ? t.zone : auMaroc(t.depart) && auMaroc(t.arrivee) ? 'maroc' : 'etranger');
/** Type de chauffeur d'un trajet : choisi au bureau, sinon déduit des villes. Villes inconnues : « mixte », le téléphone montre alors toutes les questions. */
export function typeTrajet(t = {}) {
  if (TYPES_CHAUFFEUR.includes(t.zone)) return t.zone;
  if (!simple(t.depart) || !simple(t.arrivee)) return 'mixte';
  const d = auMaroc(t.depart), a = auMaroc(t.arrivee);
  return d && a ? 'maroc' : d || a ? 'mixte' : 'etranger';
}
/** Type d'un chauffeur sur tous ses trajets d'un dossier. */
export function typeChauffeur(trajets = []) {
  const types = new Set(trajets.map(typeTrajet));
  return types.size === 1 ? [...types][0] : 'mixte';
}

const idDe = (v) => String(v?._id ?? v ?? '');
const plusUn = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
const max = (a, b) => (a > b ? a : b);

/** Ce qu'un relevé du téléphone dit de l'endroit : sortie / retour (bateau), dehors ou maroc (lieu, port). */
function indice(l) {
  const d = l.data || {};
  // Le billet du bateau est envoyé avec l'arrivée au port (d.bateau) ; « bateau » seul : anciennes versions du téléphone.
  if (l.action === 'bateau' || (l.action === 'port' && d.bateau === true)) return /^export/i.test(d.sens || '') ? 'sortie' : /^import/i.test(d.sens || '') ? 'retour' : '';
  const lieu = simple(`${d.lieu || ''} ${d.port || ''} ${d.pays || ''}`);
  if (/algeciras|etranger/.test(lieu)) return 'dehors';
  return /tanger|maroc/.test(lieu) ? 'maroc' : '';
}

/** Jours d'un chauffeur sur un dossier : Map date → zone déduite des trajets. */
function joursDuDossier(m, employe, logs, aujourdhui) {
  const legs = (m.trajets || []).filter((t) => idDe(t.chauffeur) === employe);
  const dates = logs.filter((l) => idDe(l.mission) === idDe(m)).map((l) => l.date).sort();
  const dernier = dates[dates.length - 1] || '';
  const jours = new Map();
  legs.forEach((t, i) => {
    const debut = t.dateDepart || dates[0] || m.dateMission;
    if (!debut) return;
    let fin = t.dateArrivee || (m.statut === 'en_cours' ? aujourdhui : dernier || debut);
    if (i === legs.length - 1) fin = max(fin, dernier);
    if (fin > aujourdhui) fin = aujourdhui;
    for (let d = debut; d <= fin; d = plusUn(d)) if (jours.get(d) !== 'etranger') jours.set(d, zoneTrajet(t));
  });
  return jours;
}

/** Affine la zone jour par jour avec les relevés : le jour du bateau (aller ou retour) compte comme étranger. */
function zonesReelles(jours, logs) {
  const dates = [...jours.keys()].sort();
  const parJour = new Map();
  for (const l of [...logs].sort((a, b) => `${a.date}${a.heure || ''}`.localeCompare(`${b.date}${b.heure || ''}`))) {
    const x = jours.has(l.date) && indice(l); if (x) parJour.set(l.date, [...(parJour.get(l.date) || []), x]);
  }
  const premier = [...parJour.keys()].sort().flatMap((d) => parJour.get(d)).find((x) => x !== 'maroc');
  let etat = premier === 'sortie' ? 'maroc' : premier === 'retour' ? 'etranger' : '';   // '' : rien ne le dit encore, on suit le trajet
  return new Map(dates.map((d) => {
    const xs = parJour.get(d) || [];
    const dehors = xs.some((x) => x !== 'maroc');
    const zone = dehors || etat === 'etranger' ? 'etranger' : etat || (xs.length ? 'maroc' : jours.get(d));
    const bateau = xs.filter((x) => x === 'sortie' || x === 'retour').pop();
    const dernier = xs[xs.length - 1];
    if (bateau) etat = bateau === 'sortie' ? 'etranger' : 'maroc';
    else if (dernier && (premier || dehors)) etat = dernier === 'dehors' ? 'etranger' : 'maroc';
    return [d, zone];
  }));
}

/**
 * Tous les jours payés d'un chauffeur, un seul par date (l'étranger l'emporte si deux dossiers se croisent).
 * corrections : [{ date, zone }] saisies au bureau ; zone « aucun » = jour non payé.
 */
export function joursChauffeur({ employe, missions = [], logs = [], corrections = [], aujourdhui }) {
  const id = idDe(employe);
  const parDate = new Map();
  for (const m of missions) {
    if (!['en_cours', 'terminee'].includes(m.statut)) continue;
    for (const [date, zone] of zonesReelles(joursDuDossier(m, id, logs, aujourdhui), logs)) {
      const deja = parDate.get(date);
      if (!deja || (deja.zone === 'maroc' && zone === 'etranger')) parDate.set(date, { date, zone, mission: idDe(m), ref: m.ref || '', corrige: false });
    }
  }
  for (const c of corrections) parDate.set(c.date, { mission: '', ref: '', ...parDate.get(c.date), date: c.date, zone: c.zone, corrige: true });
  return [...parDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Montant des jours : { maroc, etranger, eur, mad } — mad = total converti en dirhams. */
export function montantJours(jours, tarifs = TARIFS_JOUR, taux = 10.8) {
  const n = (z) => jours.filter((j) => j.zone === z).length;
  const maroc = n('maroc'), etranger = n('etranger'), eur = r2(etranger * num(tarifs.jourEtrangerEur));
  return { maroc, etranger, eur, mad: r2(maroc * num(tarifs.jourMarocMad) + eur * num(taux)) };
}
