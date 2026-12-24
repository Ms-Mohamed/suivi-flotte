// Application chauffeurs → reste du projet : urgence = panne ouverte, frais validé = dépenses chauffeur du dossier, début de service = dossier en cours.
import { r2 } from '../../../shared/doc.js';
import { getSettings } from '../models.js';
import { Mission, Panne } from './models.js';
import { missionCost, histo, headerFromTrips } from './commercial.js';
import { typeTrajet } from '../../../shared/salaire.js';
import { estDepense } from '../../../shared/depense.js';

const who = (log) => ({ user: { nom: log.employe?.nom || 'Chauffeur' } });

/** Panne ouverte à partir d'une urgence (SOS) du chauffeur. Idempotent : le relevé garde l'identifiant de la panne. */
export async function openPanneFromSos(log, emp) {
  if (log.type !== 'evenement' || log.action !== 'sos' || log.data?.panneId || !log.truck) return null;
  const roule = log.data?.roule !== false;
  const genre = String(log.data?.genre || 'Urgence');
  const panne = await Panne.create({
    ref: `SOS-${log.date.replace(/-/g, '')}-${String(log._id).slice(-4)}`, truck: log.truck, date: log.date,
    description: `${genre} signalée par ${emp?.nom || 'le chauffeur'}${log.note ? ` : ${log.note}` : ''}`.slice(0, 300),
    gravite: roule ? 'mineure' : 'majeure', statut: 'ouverte', immobilise: !roule, chauffeur: emp?.nom || '', observation: 'Créée automatiquement depuis l\'application chauffeur',
  });
  log.data = { ...(log.data || {}), panneId: String(panne._id) }; log.markModified('data'); await log.save();
  return panne;
}

/** Début de service rattaché à un dossier planifié : il passe « en cours ». */
export async function startMissionFromLog(log) {
  if (log.type !== 'debut' || !log.mission) return null;
  const m = await Mission.findOne({ _id: log.mission, statut: 'planifiee' }); if (!m) return null;
  m.statut = 'en_cours'; m.historique?.push?.(histo(who(log), 'statut', 'En cours (début de service du chauffeur)'));
  await m.save(); return m;
}

const PORT_NATIONAL = 'Tanger Med';
const estArriveeAuPort = (log) => log.type === 'evenement' && log.action === 'port' && !!log.mission && /^export/i.test(log.data?.sens || '');
const trajetsDe = (m, log) => m.trajets.filter((t) => String(t.chauffeur) === String(log.employe?._id ?? log.employe));

/** Chauffeur national arrivé au port à l'export : son trajet finit à Tanger Med ce jour-là. Une autre ville ou une date déjà saisies au bureau sont gardées. */
export async function arriveeNationale(log) {
  if (!estArriveeAuPort(log)) return null;
  const m = await Mission.findById(log.mission); if (!m) return null;
  const t = trajetsDe(m, log).find((x) => !x.dateArrivee && typeTrajet(x) === 'maroc' && (!x.arrivee || /tanger/i.test(x.arrivee))); if (!t) return null;
  const ville = !t.arrivee, date = !t.dateDepart || t.dateDepart <= log.date;
  if (!ville && !date) return null;
  if (ville) t.arrivee = PORT_NATIONAL;
  if (date) t.dateArrivee = log.date;
  headerFromTrips(m); m.historique?.push?.(histo(who(log), 'arrivée', `${t.arrivee} (application chauffeur)`)); await m.save();
  log.data = { ...(log.data || {}), arriveeVille: ville, arriveeDate: date }; log.markModified('data'); await log.save();
  return m;
}

/** Relevé annulé par le chauffeur : retire du trajet ce que ce relevé y avait mis, si le bureau n'y a pas touché depuis. */
export async function annulerArriveeNationale(log) {
  const { arriveeVille: ville, arriveeDate: date } = log.data || {};
  if (!estArriveeAuPort(log) || !(ville || date)) return null;
  const m = await Mission.findById(log.mission); if (!m) return null;
  const t = trajetsDe(m, log).find((x) => (!ville || x.arrivee === PORT_NATIONAL) && (!date || x.dateArrivee === log.date)); if (!t) return null;
  if (ville) t.arrivee = '';
  if (date) t.dateArrivee = '';
  headerFromTrips(m); m.historique?.push?.(histo(who(log), 'arrivée', 'Annulée (application chauffeur)')); await m.save();
  return m;
}

/** Dossier d'une dépense. Un déplacement n'est pas lié au dossier (il ajouterait des jours de paie) : il en donne la référence. */
function dossierDeDepense(log) {
  if (log.mission) return Mission.findById(log.mission);
  const ref = log.action === 'deplacement' ? String(log.data?.dossier || '') : '';
  return ref ? Mission.findOne({ ref, 'trajets.chauffeur': log.employe?._id ?? log.employe }) : null;
}

/** Frais ou déplacement validé par le bureau : ajouté aux dépenses chauffeur du tronçon du chauffeur (converti en MAD si saisi en euros). */
export async function addExpenseToMission(log) {
  if (log.type !== 'evenement' || !estDepense(log) || !(log.montant > 0) || log.data?.imputeDossier) return null;
  const m = await dossierDeDepense(log); if (!m) return null;
  const leg = m.trajets.find((t) => String(t.chauffeur) === String(log.employe?._id ?? log.employe)); if (!leg) return null;
  const taux = (await getSettings()).tauxEurMad || 10.8;
  const mad = String(log.data?.devise).toLowerCase() === 'eur' ? r2(log.montant * taux) : log.montant;
  leg.depensesChauffeur = r2((leg.depensesChauffeur || 0) + mad);
  m.coutTotal = missionCost(m, m.coutsLies || 0);
  m.historique?.push?.(histo(who(log), 'frais chauffeur', `${log.data?.genre || (log.action === 'deplacement' ? 'Déplacement' : 'Frais')} ${mad} MAD (application chauffeur)`));
  await m.save();
  log.data = { ...(log.data || {}), imputeDossier: true, montantMad: mad }; log.markModified('data');
  return m;
}
