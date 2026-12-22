// Résultat d'un camion : dépenses et pannes rattachées comptées partout, une seule fois ; rentabilité = toutes les recettes − tous les coûts.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { boot, close } from './helpers.js';
import { lignesHorsOperations } from '../src/biz/coutsCamion.js';
import { Operation } from '../src/models.js';
import { localDate } from '../../shared/calc.js';

let app, entetes, truck;
const appel = async (verbe, p, b) => {
  const r = await request(app)[verbe](`/api/${p}`).set(entetes).send(b);
  assert.ok(r.status < 300, `${p} ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};
const lire = (p) => appel('get', p), post = (p, b) => appel('post', p, b), put = (p, b) => appel('put', p, b);
before(async () => {
  const b = await boot(); app = b.app; entetes = { ...b.auth(), 'X-Confirm-Caisse': '1' };
  truck = (await post('trucks', { immatriculation: 'R-1' }))._id;
});
after(close);

test('expenses and breakdowns become truck cost lines; an unknown category is kept', () => {
  const l = lignesHorsOperations({
    depenses: [{ truck: 't', date: '2026-12-02', categorie: 'Pneumatiques', montant: 400 }, { truck: 't', date: '2026-12-02', categorie: 'Autre', montant: 50 }, { truck: null, date: '2026-12-02', categorie: 'Loyer', montant: 900 }],
    pannes: [{ truck: 't', date: '2026-12-05', cout: 300 }, { truck: 't', date: '2026-12-06', cout: 400 }],
  });
  assert.deepEqual(l.map((x) => [x.code, x.montant, !!x.autre]), [['61222000', 400, false], ['61330000', 50, true], ['61330000', 300, false]]);
});

test('a truck result is the same on every page and includes its expenses and breakdowns', async () => {
  await put(`entries/${truck}/2026-05`, { amounts: { 61340000: 1000, 61455000: 350 }, annuel: { 61610000: 1200 } });
  await post('operations', { truck, date: '2026-05-10', lignes: [{ code: '71210000', montant: 10000, km: 500 }, { code: '61420000', montant: 200 }] });
  await post('depenses', { date: '2026-05-11', categorie: 'Réparations', libelle: 'Freins', montant: 700, truck, mode: 'virement' });
  await post('pannes', { truck, date: '2026-05-12', description: 'Alternateur', cout: 300 });
  await post('pannes', { truck, date: '2026-05-13', description: 'Freins (même réparation)', cout: 700 });
  const charges = 1000 + 350 + 100 + 200 + 700 + 300;

  const fiche = await lire(`entries/${truck}/2026-05`);
  assert.equal(fiche.calc.B, charges);
  assert.equal(fiche.ops.n, 2, 'les dépenses ne sont pas des lignes du journal');
  assert.equal((await lire('reports/dashboard?month=2026-05')).totals.B, charges);
  const mois = (await lire('reports/semaines?unit=mois&nb=1&date=2026-05-20')).flotte[0];
  assert.equal(mois.B + mois.F, charges);

  const couts = await lire('couts/camions?from=2026-05&to=2026-05');
  assert.equal(couts.totals.total, charges);
  assert.equal(couts.totals.other, 450);
  assert.equal(couts.totals.maintenance, 1000);

  const r = await lire('rentabilite?from=2026-05-01&to=2026-05-31'), v = r.parVehicule[0];
  assert.deepEqual([v.produits, v.charges, v.net], [10000, charges, 10000 - charges]);
  assert.equal((await lire('couts/global?from=2026-05-01&to=2026-05-31')).totals.total, charges);
  assert.equal(r.kpis.coutsTotal, charges);
  assert.equal(r.kpis.profit, 10000 - charges);
});

test('driver expenses never enter the truck figures, but stay in All costs', async () => {
  const t = (await post('trucks', { immatriculation: 'R-2' }))._id;
  await post('operations', { truck: t, date: '2026-07-10', lignes: [{ code: '71210000', montant: 5000, km: 100 }, { code: '61420000', montant: 80 }] });
  await post('depenses', { date: '2026-07-11', categorie: 'Frais de déplacement', libelle: 'Hôtel chauffeur', montant: 600, truck: t, mode: 'virement' });
  // Ligne recopiée sur le camion par une ancienne version : ignorée, sans être effacée.
  await Operation.create({ truck: t, date: '2026-07-12', month: '2026-07', code: '61430000', montant: 300, kind: 'voyage', meta: { missionId: 'ancien' } });

  const { calc, ops } = await lire(`entries/${t}/2026-07`);
  assert.deepEqual([calc.A, calc.B, ops.n], [5000, 80, 2]);
  const mois = (await lire('reports/semaines?unit=mois&nb=1&date=2026-07-20')).flotte[0];
  assert.equal(mois.B, 80);
  assert.equal((await lire('couts/camions?from=2026-07&to=2026-07')).totals.total, 80);
  const r = await lire('rentabilite?from=2026-07-01&to=2026-07-31');
  assert.equal(r.parVehicule.find((v) => v.id === t).charges, 80);
  const global = (await lire('couts/global?from=2026-07-01&to=2026-07-31')).totals;
  assert.deepEqual([global.deplacement, global.total], [600, 680]);
});

test('before the switch month the sheet already holds the month totals: expenses are not added again', async () => {
  await put('settings', { societe: 'Test', tauxIS: 20, cotisationMinimale: 0.25, cotisationMinimaleActive: true, dateBascule: '2026-06' });
  assert.equal((await lire(`entries/${truck}/2026-05`)).calc.lignes['61330000'], 0);
});

test('the day changes at midnight in Morocco, not one hour later', () => {
  assert.equal(localDate(new Date('2026-12-21T23:30:00Z')), '2026-12-22');
  assert.equal(localDate(new Date('2026-12-21T22:30:00Z')), '2026-12-21');
});
