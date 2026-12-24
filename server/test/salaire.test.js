// Paie des chauffeurs : jours Maroc / étranger. Fonctions pures, sans base de données.
import test from 'node:test';
import assert from 'node:assert/strict';
import { joursChauffeur, montantJours, zoneTrajet, typeTrajet, typeChauffeur } from '../../shared/salaire.js';
import { calcBulletin, PAIE_DEFAUTS } from '../src/biz/rh.js';

const E = 'emp1', AUJ = '2026-12-21';
const dossier = (over = {}, trajet = {}) => ({ _id: 'm1', ref: 'D-1', statut: 'terminee', trajets: [{ chauffeur: E, depart: 'Tanger', arrivee: 'Casablanca', dateDepart: '2026-12-01', dateArrivee: '2026-12-10', ...trajet }], ...over });
const log = (date, action, data, over = {}) => ({ mission: 'm1', date, heure: '10:00', action, data, ...over });
const calc = (missions, logs = [], corrections = [], aujourdhui = AUJ) => joursChauffeur({ employe: E, missions, logs, corrections, aujourdhui });
const zones = (jours) => jours.map((j) => (j.zone === 'maroc' ? 'M' : j.zone === 'etranger' ? 'E' : '-')).join('');
const bateau = (date, sens) => log(date, 'bateau', { sens });

test('4000 DH a month + a 10-day dossier in Morocco = 6000 DH', () => {
  const j = calc([dossier()]);
  assert.deepEqual(montantJours(j), { maroc: 10, etranger: 0, eur: 0, mad: 2000 });
  const b = calcBulletin({ typeSalaire: 'mensuel', salaireBase: 4000, soumisCnss: false }, { deplacement: montantJours(j) }, PAIE_DEFAUTS);
  assert.deepEqual([b.base, b.indemnites, b.net], [4000, 2000, 6000]);
});

test('a 14-day dossier abroad pays 14 x 30 EUR', () => {
  const j = calc([dossier({}, { arrivee: 'Berlin', dateArrivee: '2026-12-14' })]);
  assert.deepEqual(montantJours(j, undefined, 10.8), { maroc: 0, etranger: 14, eur: 420, mad: 4536 });
});

test('ferry days are paid as abroad, the days before and after in Morocco', () => {
  const m = dossier({}, { arrivee: 'Berlin', dateArrivee: '2026-12-08' });
  assert.equal(zones(calc([m], [bateau('2026-12-03', 'Export'), bateau('2026-12-07', 'Import')])), 'MMEEEEEM');
});

test('a Tanger entry sent after boarding does not bring the driver back to Morocco', () => {
  const m = dossier({}, { arrivee: 'Berlin', dateArrivee: '2026-12-05' });
  assert.equal(zones(calc([m], [bateau('2026-12-02', 'Export'), log('2026-12-02', 'rapport', { lieu: 'Tanger Med' }, { heure: '18:00' })])), 'MEEEE');
});

test('a ferry ticket sent with the port arrival counts like the old ferry entry', () => {
  const m = dossier({}, { arrivee: 'Berlin', dateArrivee: '2026-12-08' });
  const port = (date, sens, port) => log(date, 'port', { sens, port, bateau: true });
  assert.equal(zones(calc([m], [port('2026-12-03', 'Export', 'Tanger Med'), log('2026-12-04', 'douane_dep', { douane: 'Tanger Med' }), port('2026-12-07', 'Import', 'Algeciras')])), 'MMEEEEEM');
});

test('phone without port question: the crossing and the evening cities are enough for the pay', () => {
  const m = dossier({}, { arrivee: 'Berlin', dateArrivee: '2026-12-08' });
  const nuit = (date, lieu, pays) => log(date, 'rapport', { lieu, pays }, { heure: '20:00' });
  // Billet du bateau non photographié : la traversée est quand même signalée.
  assert.equal(zones(calc([m], [log('2026-12-03', 'port', { sens: 'Export', port: 'Tanger Med', bateau: true }), log('2026-12-04', 'douane_dep', { sens: 'Export' }), log('2026-12-07', 'port', { sens: 'Import', port: 'Algeciras', bateau: true }), log('2026-12-08', 'douane_dep', { sens: 'Import' })])), 'MMEEEEEM');
  // Arrivées au port oubliées : les villes du soir suffisent.
  assert.equal(zones(calc([m], [nuit('2026-12-01', 'Casablanca', 'Maroc'), nuit('2026-12-02', 'Tanger', 'Maroc'), nuit('2026-12-03', 'Madrid', 'Étranger'), nuit('2026-12-07', 'Lyon', 'Étranger'), nuit('2026-12-08', 'Tanger', 'Maroc')])).slice(0, 7), 'MMEEEEE');
});

test('without ferry entry, an international trip is abroad except days seen in Morocco', () => {
  const m = dossier({}, { arrivee: 'Berlin', dateArrivee: '2026-12-04' });
  assert.equal(zones(calc([m], [log('2026-12-01', '', { lieu: 'Tanger Med' })])), 'MEEE');
  assert.equal(zones(calc([m], [log('2026-12-03', '', { lieu: 'Étranger' })])), 'EEEE');
});

test('an open dossier counts up to today, a planned or cancelled one counts nothing', () => {
  assert.equal(calc([dossier({ statut: 'en_cours' }, { dateArrivee: '' })], [], [], '2026-12-05').length, 5);
  assert.equal(calc([dossier({ statut: 'en_cours' }, { dateArrivee: '2026-12-30' })], [], [], '2026-12-05').length, 5);
  assert.equal(calc([dossier({ statut: 'planifiee' }), dossier({ statut: 'annulee' })]).length, 0);
});

test('a day shared by two dossiers is paid once, at the higher zone', () => {
  const j = calc([dossier({}, { dateArrivee: '2026-12-03' }), dossier({ _id: 'm2', ref: 'D-2' }, { arrivee: 'Madrid', dateDepart: '2026-12-03', dateArrivee: '2026-12-04' })]);
  assert.equal(zones(j), 'MMEE');
});

test('only the legs of this driver count', () => {
  const m = dossier(); m.trajets.push({ chauffeur: 'autre', depart: 'Tanger', arrivee: 'Berlin', dateDepart: '2026-12-11', dateArrivee: '2026-12-15' });
  assert.equal(calc([m]).length, 10);
});

test('the office can change, cancel or add a day', () => {
  const m = dossier({}, { dateArrivee: '2026-12-03' });
  const j = calc([m], [], [{ date: '2026-12-01', zone: 'aucun' }, { date: '2026-12-02', zone: 'etranger' }, { date: '2026-12-09', zone: 'maroc' }]);
  assert.equal(zones(j), '-EMM');
  assert.deepEqual([montantJours(j).maroc, montantJours(j).etranger], [2, 1]);
});

test('a night in a Moroccan city counts as a day in Morocco', () => {
  const m = dossier({}, { arrivee: 'Berlin', dateArrivee: '2026-12-03' });
  assert.equal(zones(calc([m], [log('2026-12-01', 'rapport', { lieu: 'Fès', pays: 'Maroc' })])), 'MEE');
});

test('driver type: chosen by the office, otherwise read from the cities', () => {
  assert.equal(typeTrajet({ depart: 'Casablanca', arrivee: 'Tanger Med' }), 'maroc');
  assert.equal(typeTrajet({ depart: 'Tanger', arrivee: 'Madrid' }), 'mixte');
  assert.equal(typeTrajet({ depart: 'Madrid', arrivee: 'Paris' }), 'etranger');
  assert.equal(typeTrajet({ depart: 'Tanger', arrivee: 'Madrid', zone: 'maroc' }), 'maroc');
  assert.equal(typeTrajet({}), 'mixte', 'unknown cities: the phone shows every question');
  assert.equal(typeChauffeur([{ zone: 'maroc' }, { zone: 'etranger' }]), 'mixte');
  assert.equal(typeChauffeur([{ zone: 'maroc' }, { zone: 'maroc' }]), 'maroc');
  assert.equal(zoneTrajet({ depart: 'Tanger', arrivee: 'Fès', zone: 'mixte' }), 'etranger', 'both: paid abroad except the days seen in Morocco');
});

test('zone from the cities, unless the office chose it', () => {
  assert.equal(zoneTrajet({ depart: 'Tanger Med', arrivee: 'Fès' }), 'maroc');
  assert.equal(zoneTrajet({ depart: 'Rotterdam', arrivee: 'Tanger' }), 'etranger');
  assert.equal(zoneTrajet({ depart: 'Tanger', arrivee: 'Sidi Bibi', zone: 'maroc' }), 'maroc');
  assert.equal(zoneTrajet({ depart: 'Casablanca', arrivee: 'Salem' }), 'etranger');
});
