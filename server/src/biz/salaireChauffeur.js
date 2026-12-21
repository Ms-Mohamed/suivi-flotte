// Paie des chauffeurs : salaire mensuel + jours de déplacement (Maroc / étranger) comptés sur les dossiers et les relevés du téléphone.
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { getSettings } from '../models.js';
import { joursChauffeur, montantJours, DOSSIER_LONG_JOURS } from '../../../shared/salaire.js';
import { r2 } from '../../../shared/doc.js';
import { addDays } from '../ops.js';
import { wrap, httpError, today, zDate, zId } from './util.js';
import { Bulletin, DriverLog, Employe, JourChauffeur, Mission } from './models.js';
import { paieConfig } from './paieConfig.js';

const RECUL_JOURS = 90;   // un dossier commencé avant le mois peut encore y compter des jours
const PERIODE = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Période invalide (AAAA-MM)');
const legsDe = (m, id) => m.trajets.filter((t) => String(t.chauffeur) === id);

/** Avance remise, dépenses validées et ce que la société doit rembourser au chauffeur sur ce dossier. */
function fraisDossier(m, id) {
  const somme = (k) => r2(legsDe(m, id).reduce((s, t) => s + (t[k] || 0), 0));
  const avance = somme('avance'), depenses = somme('depensesChauffeur');
  return { avance, depenses, aRembourser: r2(Math.max(0, depenses - avance)) };
}

/** Paie de déplacement de plusieurs chauffeurs pour un mois : Map id → { jours du mois, totaux, dossiers (en entier) }. */
export async function deplacementsDuMois(ids, periode) {
  const de = addDays(`${periode}-01`, -RECUL_JOURS), a = `${periode}-31`;
  const dates = { $gte: de, $lte: a };
  const [missions, logs, corrections, cfg, settings] = await Promise.all([
    Mission.find({ statut: { $in: ['en_cours', 'terminee'] }, 'trajets.chauffeur': { $in: ids }, $or: [{ dateMission: dates }, { 'trajets.dateDepart': dates }] }, { ref: 1, statut: 1, dateMission: 1, trajets: 1 }).lean(),
    DriverLog.find({ employe: { $in: ids }, date: dates }, { employe: 1, mission: 1, date: 1, heure: 1, action: 1, data: 1 }).lean(),
    JourChauffeur.find({ employe: { $in: ids }, date: dates }).lean(),
    paieConfig(), getSettings(),
  ]);
  const taux = Number(settings.tauxEurMad) || 10.8;
  const tarifs = { jourMarocMad: cfg.jourMarocMad, jourEtrangerEur: cfg.jourEtrangerEur, taux };
  return new Map(ids.map((x) => {
    const id = String(x), aLui = (d) => String(d.employe) === id;
    const siennes = missions.filter((m) => legsDe(m, id).length);
    const tous = joursChauffeur({ employe: id, missions: siennes, logs: logs.filter(aLui), corrections: corrections.filter(aLui), aujourdhui: today() });
    const jours = tous.filter((j) => j.date.startsWith(periode));
    const presents = new Set(jours.map((j) => j.mission));
    const dossiers = siennes.filter((m) => presents.has(String(m._id))).map((m) => {
      const j = tous.filter((t) => t.mission === String(m._id) && t.zone !== 'aucun');
      return { _id: String(m._id), ref: m.ref, statut: m.statut, ...montantJours(j, tarifs, taux), long: j.length > DOSSIER_LONG_JOURS, ...fraisDossier(m, id) };
    });
    return [id, { jours, ...montantJours(jours, tarifs, taux), dossiers, tarifs }];
  }));
}

const salaireMensuel = (e) => (e.typeSalaire === 'mensuel' ? e.salaireBase || 0 : 0);
/** Résumé pour le téléphone du chauffeur : mois en cours. */
export async function paieDuTelephone(emp) {
  const periode = today().slice(0, 7);
  const d = (await deplacementsDuMois([emp._id], periode)).get(String(emp._id));
  const salaire = salaireMensuel(emp);
  return { periode, salaire, maroc: d.maroc, etranger: d.etranger, eur: d.eur, indemnites: d.mad, total: r2(salaire + d.mad), tarifs: d.tarifs, dossiers: d.dossiers };
}

export function mountSalaireChauffeur(r) {
  const admin = requireRole();
  r.get('/salaire-chauffeurs', admin, wrap(async (req, res) => {
    const periode = PERIODE.parse(req.query.periode || today().slice(0, 7));
    const emps = await Employe.find({ poste: { $regex: 'chauffeur|driver', $options: 'i' } }).sort({ nom: 1 }).lean();
    const [paies, bulletins] = await Promise.all([deplacementsDuMois(emps.map((e) => e._id), periode), Bulletin.find({ periode, statut: { $ne: 'brouillon' } }, { employe: 1 }).lean()]);
    const verrouilles = new Set(bulletins.map((b) => String(b.employe)));
    const items = emps.filter((e) => e.statut !== 'inactif' || paies.get(String(e._id)).jours.length).map((e) => {
      const { mad, tarifs, ...d } = paies.get(String(e._id)); const salaire = salaireMensuel(e);
      return { employe: { _id: String(e._id), nom: e.nom, matricule: e.matricule }, typeSalaire: e.typeSalaire, salaire, ...d, indemnites: mad, total: r2(salaire + mad),
        aRembourser: r2(d.dossiers.reduce((s, x) => s + x.aRembourser, 0)), verrouille: verrouilles.has(String(e._id)) };
    });
    const s = (k) => r2(items.reduce((t, x) => t + x[k], 0));
    const cfg = await paieConfig();
    res.json({ periode, items, tarifs: { jourMarocMad: cfg.jourMarocMad, jourEtrangerEur: cfg.jourEtrangerEur }, totaux: { maroc: s('maroc'), etranger: s('etranger'), indemnites: s('indemnites'), salaire: s('salaire'), total: s('total'), aRembourser: s('aRembourser') } });
  }));
  /** Correction d'un jour par le bureau ; zone vide = revenir au calcul automatique. */
  r.put('/salaire-chauffeurs/jours', admin, wrap(async (req, res) => {
    const b = z.object({ employe: zId, date: zDate, zone: z.enum(['', 'maroc', 'etranger', 'aucun']) }).parse(req.body);
    if (!(await Employe.exists({ _id: b.employe }))) throw httpError(404, 'Employé introuvable');
    if (await Bulletin.exists({ employe: b.employe, periode: b.date.slice(0, 7), statut: { $ne: 'brouillon' } })) throw httpError(409, 'Paie de la période validée : annulez la validation pour corriger un jour');
    const cle = { employe: b.employe, date: b.date };
    if (!b.zone) await JourChauffeur.deleteOne(cle);
    else await JourChauffeur.findOneAndUpdate(cle, { $set: { zone: b.zone, par: req.user.nom || req.user.email } }, { upsert: true });
    res.json({ ok: true });
  }));
}
