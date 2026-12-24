// « All costs » : chaque coût du projet est présent, et compté une seule fois. Fonction pure, sans base de données.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assemblerCouts, CATEGORIES_COUTS } from '../src/biz/coutsGlobal.js';

const P = { from: '2026-12-01', to: '2026-12-31' };
const trucks = [{ _id: 't1', immatriculation: '5028-D-40' }];
const op = (code, montant, over = {}) => ({ truck: 't1', date: '2026-12-10', code, montant, kind: 'voyage', meta: {}, ...over });
const run = (data, p = P) => assemblerCouts({ trucks, ...data }, p);

test('every source of cost reaches the total, in its category', () => {
  const { totals } = run({
    ops: [op('61330000', 1000, { kind: 'entretien' }), op('61222000', 2000), op('61221000', 3000, { kind: 'plein' }), op('61420000', 100), op('61455000', 50), op('71210000', 99999)],
    depenses: [{ date: '2026-12-02', categorie: 'Loyer', libelle: 'Bureau', montant: 700 }, { date: '2026-12-02', categorie: 'Taxes & vignettes', libelle: 'Vignette', montant: 60, truck: 't1' }, { date: '2026-12-02', categorie: 'Réparations', libelle: 'Joint', montant: 40, truck: 't1' }],
    missions: [{ _id: 'm1', ref: 'D-1', statut: 'en_cours', dateMission: '2026-12-05', coutST: 500, fraisDossier: [{ categorie: 'parking', montant: 80 }], trajets: [{ depensesChauffeur: 200 }] }],
    logs: [{ action: 'frais', valide: true, date: '2026-12-06', montant: 10, data: { devise: 'eur' } }],
    bulletins: [{ periode: '2026-12', statut: 'validee', brut: 4000, indemnites: 2000 }],
    achats: [{ _id: 'a1', statut: 'validee', date: '2026-12-07', totalHT: 900, totalTTC: 1080 }],
    pannes: [{ truck: 't1', date: '2026-12-08', cout: 350, description: 'Alternateur' }], tmsa: [{ date: '2026-12-09', cout: 25 }],
    caisse: [{ date: '2026-12-09', sens: 'sortie', source: 'manuel', libelle: 'Café', categorie: '', montant: 15 }],
  });
  assert.deepEqual(totals, { maintenance: 1390, pneus: 2000, carburant: 3000, peage: 100, trucks: 110, deplacement: 308, salary: 6000, shipments: 580, achats: 900, office: 740, total: 15128 });
});

test('the same cost is never counted twice', () => {
  const { totals } = run({
    missions: [{ _id: 'm1', ref: 'D-1', statut: 'terminee', dateMission: '2026-12-05', charges: [{ code: '61420000', montant: 90 }], trajets: [{ depensesChauffeur: 200 }] }],
    ops: [op('61420000', 90, { meta: { missionId: 'm1' } }), op('61430000', 200, { meta: { missionId: 'm1' } }), op('61221000', 1500, { kind: 'plein', meta: { achatId: 'a1' } }), op('61330000', 350, { kind: 'entretien' })],
    achats: [{ _id: 'a1', statut: 'validee', date: '2026-12-10', totalHT: 1500 }],
    pannes: [{ truck: 't1', date: '2026-12-01', cout: 350, description: 'Alternateur' }],
    logs: [{ action: 'frais', valide: true, date: '2026-12-06', montant: 200, data: { imputeDossier: true } }],
    caisse: [{ date: '2026-12-09', sens: 'sortie', source: 'entretien', libelle: 'Entretien', montant: 350 }, { date: '2026-12-09', sens: 'sortie', source: 'manuel', libelle: 'Versement banque', montant: 5000 }],
  });
  assert.deepEqual([totals.peage, totals.deplacement, totals.carburant, totals.achats, totals.maintenance, totals.office, totals.total], [90, 200, 1500, 0, 350, 0, 2140]);
});

test('monthly sheet: its costs count, except salaries when payslips exist and variable costs after the switch month', () => {
  const entries = [{ truck: 't1', month: '2026-12', amounts: { 61340000: 800, 61710000: 4000, 61330000: 300 } }];
  assert.deepEqual([run({ entries }).totals.trucks, run({ entries }).totals.salary, run({ entries }).totals.maintenance], [800, 4000, 300]);
  const r = run({ entries, bulletins: [{ periode: '2026-12', statut: 'brouillon', brut: 4100 }], settings: { dateBascule: '2026-12' } });
  assert.deepEqual([r.totals.salary, r.totals.maintenance], [4100, 0]);
  assert.equal(run({ entries, joursPaie: [{ date: '2026-12', libelle: 'Karim', montant: 2000 }] }).totals.salary, 4000);
});

test('driver days without a payslip count; entries to validate are shown apart', () => {
  const r = run({ joursPaie: [{ date: '2026-12', libelle: 'Karim', montant: 2000 }], logs: [{ action: 'frais', valide: false, date: '2026-12-06', montant: 10, data: { devise: 'eur' } }, { type: 'plein', valide: false, date: '2026-12-06', montant: 500 }] });
  assert.equal(r.totals.total, 2000);
  assert.deepEqual(r.attente, { nb: 2, montant: 608 });
});

test('dates outside the period, cancelled dossiers and draft purchases are ignored', () => {
  const r = run({ ops: [op('61330000', 1000, { date: '2026-11-30' })], missions: [{ _id: 'm', ref: 'X', statut: 'annulee', dateMission: '2026-12-05', coutST: 500 }], achats: [{ _id: 'a', statut: 'brouillon', date: '2026-12-05', totalHT: 5 }] });
  assert.equal(r.totals.total, 0);
  assert.deepEqual(Object.keys(r.lignes), CATEGORIES_COUTS);
});

test('a déplacement price counts like an expense: once validated, and not again when it is in the dossier', () => {
  const dep = (over) => ({ action: 'deplacement', valide: true, date: '2026-12-06', montant: 100, data: { devise: 'dh' }, ...over });
  const total = (logs) => run({ logs }).totals.deplacement;
  assert.equal(total([dep()]) - total([]), 100);
  assert.equal(total([dep({ data: { imputeDossier: true } })]) - total([]), 0);
  assert.equal(run({ logs: [dep({ valide: false })] }).attente.nb, 1);
});
