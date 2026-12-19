// Liens entre modules : maintenance payée en espèces → caisse ; dépense pneus d'un camion → page Maintenance ; plein importé modifié → achat à jour.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { boot, close } from './helpers.js';

const H = (t) => ({ Authorization: `Bearer ${t}`, 'X-Confirm-Caisse': '1' });
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
let app, A, truck;
const post = (p, b) => request(app).post(`/api/${p}`).set(A).send(b);
const put = (p, b) => request(app).put(`/api/${p}`).set(A).send(b);
const get = (p) => request(app).get(`/api/${p}`).set(A);
const del = (p) => request(app).delete(`/api/${p}`).set(A);
const cashFrom = async (source) => ok(await get('caisse?limit=200')).items.filter((c) => c.source === source);

before(async () => { const b = await boot(); app = b.app; A = H(b.token); truck = ok(await post('trucks', { immatriculation: '5028-D-40' }), 201)._id; });
after(close);

test('maintenance paid in cash feeds the cash book, and follows edits, deletion and restoration', async () => {
  const body = { truck, date: '2026-12-10', type: 'curative', categorie: 'pneus', garage: 'Michelin', kmCompteur: 1000, montant: 1500, description: '2 pneus', mode: 'especes' };
  const o = ok(await post('entretien', body), 201);
  let cash = await cashFrom('entretien');
  assert.equal(cash.length, 1);
  assert.deepEqual([cash[0].sens, cash[0].montant, cash[0].date], ['sortie', 1500, '2026-12-10']);
  ok(await put(`entretien/${o.id}`, { ...body, montant: 1600 }));
  assert.equal((await cashFrom('entretien'))[0].montant, 1600);
  ok(await del(`operations/${o.id}`));
  assert.equal((await cashFrom('entretien')).length, 0);
  ok(await post(`operations/${o.id}/restaurer`, {}));
  assert.equal((await cashFrom('entretien')).length, 1);
  ok(await put(`entretien/${o.id}`, { ...body, mode: 'virement' }));
  assert.equal((await cashFrom('entretien')).length, 0);
});

test('maintenance paid by transfer or without a mode never touches the cash book', async () => {
  const before = (await cashFrom('entretien')).length;
  ok(await post('entretien', { truck, date: '2026-12-11', categorie: 'vidange', montant: 800, mode: 'virement' }), 201);
  ok(await post('entretien', { truck, date: '2026-12-11', categorie: 'vidange', montant: 800 }), 201);
  assert.equal((await cashFrom('entretien')).length, before);
});

test('a tyre expense entered on a truck shows in that truck maintenance history and in the cash book', async () => {
  const d = ok(await post('depenses', { date: '2026-12-12', categorie: 'Pneumatiques', libelle: 'Pneus x4', montant: 4000, truck, mode: 'especes' }), 201);
  assert.equal((await cashFrom('depense')).length, 1);
  const m = ok(await get(`entretien?truck=${truck}`));
  const row = m.items.find((i) => i.depense);
  assert.ok(row, 'dépense visible dans la maintenance');
  assert.deepEqual([row.categorie, row.montant, row.id], ['pneus', 4000, d._id]);
  assert.ok(m.kpis.cout >= 4000);
  // lecture seule : pas de modification ni de suppression depuis la maintenance
  assert.equal((await put(`entretien/${d._id}`, { truck, date: '2026-12-12', categorie: 'pneus', montant: 1 })).status, 404);
  // les coûts du camion ne comptent pas la dépense deux fois
  const costs = ok(await get('couts/camions?from=2026-12&to=2026-12')).items.find((x) => x.immatriculation === '5028-D-40');
  assert.equal(costs.byCat.pneus, 4000 + 1500); // dépense + intervention pneus du premier test, chacune une seule fois
});
