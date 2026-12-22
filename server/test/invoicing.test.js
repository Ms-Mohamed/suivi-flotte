// Facturation depuis un dossier : une ligne par mode de prix, TVA par taux, dossier sans trajet, profit sans double compte, émission atomique.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { boot, close } from './helpers.js';
import { lignesDepuisMission } from '../src/biz/commercial.js';
import { Mission } from '../src/biz/models.js';
import { localDate } from '../../shared/calc.js';

const D = localDate();
let app, A, t1, cl;
const post = (p, b) => request(app).post(`/api/${p}`).set(A).send(b);
const put = (p, b) => request(app).put(`/api/${p}`).set(A).send(b);
const get = (p) => request(app).get(`/api/${p}`).set(A);
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
const trip = (over = {}) => ({ depart: 'Tanger', arrivee: 'Casa', dateDepart: D, dateArrivee: D, truck: t1, kmCamion: 300, kmClient: 300, ...over });
const mission = (over = {}) => ({ client: cl, dateMission: D, statut: 'terminee', mode: 'forfait', prixForfait: 1000, tva: 20, trajets: [trip()], ...over });

before(async () => {
  const b = await boot(); app = b.app; A = { Authorization: `Bearer ${b.token}` };
  t1 = ok(await post('trucks', { immatriculation: '91001-A-1' }), 201)._id;
  cl = ok(await post('clients', { nom: 'Client Facture' }), 201)._id;
});
after(close);

test('invoice line follows the pricing mode of the dossier', () => {
  const base = { ref: 'M-1', tva: 20, _id: 'x', trajets: [{ kmClient: 1000 }] };
  const km = lignesDepuisMission({ ...base, mode: 'km', prixKm: 10, tonnage: 25, prixUnitaire: 0 });
  assert.equal(km[0].qte * km[0].pu, 10000, 'km dossier with a tonnage must still bill km x price');
  assert.equal(km[0].unite, 'km');
  const forfait = lignesDepuisMission({ ...base, mode: 'forfait', prixForfait: 5000, tonnage: 25 });
  assert.equal(forfait[0].qte * forfait[0].pu, 5000);
  const tonnage = lignesDepuisMission({ ...base, mode: 'tonnage', tonnage: 20, prixUnitaire: 50 });
  assert.equal(tonnage[0].qte * tonnage[0].pu, 1000);
});

test('km dossier with tonnage: invoice total equals dossier total', async () => {
  const m = ok(await post('missions', mission({ mode: 'km', prixKm: 10, tonnage: 25, trajets: [trip({ kmClient: 1000, kmCamion: 1000 })] })), 201);
  assert.equal(m.totalHT, 10000);
  const f = ok(await post('factures/depuis-missions', { client: cl, missionIds: [m._id] }), 201);
  assert.equal(f.totalHT, 10000);
});

test('regrouper keeps one line per VAT rate', async () => {
  const a = ok(await post('missions', mission({ prixForfait: 1000, tva: 0 })), 201);
  const b = ok(await post('missions', mission({ prixForfait: 1000, tva: 20 })), 201);
  const f = ok(await post('factures/depuis-missions', { client: cl, missionIds: [a._id, b._id], regrouper: true }), 201);
  assert.equal(f.lignes.length, 2);
  assert.equal(f.totalHT, 2000);
  assert.equal(f.totalTVA, 200, 'VAT only on the 20 % part');
});

test('dossier without VAT: TTC equals HT', async () => {
  const m = ok(await post('missions', mission({ tva: 0 })), 201);
  assert.equal(m.totalTTC, m.totalHT);
  const f = ok(await post('factures/depuis-missions', { client: cl, missionIds: [m._id] }), 201);
  assert.equal(f.totalTTC, f.totalHT);
});

test('saving a dossier without trips keeps its header fields', async () => {
  const m = ok(await post('missions', mission({ mode: 'km', prixKm: 5, trajets: [trip({ kmClient: 200 })] })), 201);
  const doc = await Mission.findById(m._id);
  doc.trajets = []; doc.distance = 200; await doc.save();
  const body = { client: cl, dateMission: D, statut: 'terminee', mode: 'km', prixKm: 5, tva: 20, trajets: [] };
  const r = ok(await put(`missions/${m._id}`, body));
  assert.equal(r.distance, 200, 'distance must not be reset to 0');
  assert.equal(r.totalHT, 1000);
  assert.ok(r.truck, 'truck must be kept');
});

test('profitability counts linked fuel once', async () => {
  const m = ok(await post('missions', mission({ prixForfait: 5000 })), 201);
  const id = ok(await post('carburant', { truck: t1, date: D, kmCompteur: 1000, litres: 100, prixLitre: 10, montant: 1000 }), 201).id;
  const avant = (await get(`rentabilite?from=${D}&to=${D}`)).body.kpis;
  ok(await put(`missions/${m._id}/couts-lies`, { operationIds: [id] }));
  const apres = (await get(`rentabilite?from=${D}&to=${D}`)).body.kpis;
  assert.equal(apres.coutMissions, avant.coutMissions + 1000, 'the dossier now carries its fuel');
  assert.deepEqual([apres.coutsTotal, apres.profit], [avant.coutsTotal, avant.profit], 'fuel linked to a dossier is not counted a second time');
});

test('issuing an invoice twice in parallel emits once with one number', async () => {
  const m = ok(await post('missions', mission()), 201);
  const f = ok(await post('factures/depuis-missions', { client: cl, missionIds: [m._id] }), 201);
  const [a, b] = await Promise.all([post(`factures/${f._id}/emettre`, {}), post(`factures/${f._id}/emettre`, {})]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
});

test('quote converts to a single invoice even with a double click', async () => {
  const d = ok(await post('devis', { client: cl, date: D, lignes: [{ designation: 'Transport', qte: 1, pu: 1000, tva: 20 }] }), 201);
  const [a, b] = await Promise.all([post(`devis/${d._id}/convertir`, {}), post(`devis/${d._id}/convertir`, {})]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
});

test('EUR invoice: amounts stay in MAD, the rate is frozen on the invoice', async () => {
  const m = ok(await post('missions', mission({ mode: 'km', prixKm: 10.8, tva: 0, trajets: [trip({ kmClient: 3705 })] })), 201);
  const f = ok(await post('factures/depuis-missions', { client: cl, missionIds: [m._id] }), 201);
  assert.deepEqual([f.devise, f.taux, f.totalTTC], ['EUR', 10.8, 40014]);
  const mad = ok(await post('factures', { client: cl, date: D, lignes: [{ designation: 'Transport', qte: 1, pu: 100, tva: 20 }] }), 201);
  assert.deepEqual([mad.devise, mad.taux], ['MAD', 1]);
});

test('invoice numbers continue after the last number used, and never go back', async () => {
  const issue = async (date) => { const f = ok(await post('factures', { client: cl, date, lignes: [{ designation: 'Transport', qte: 1, pu: 100, tva: 0 }] }), 201); return ok(await post(`factures/${f._id}/emettre`, {})).numero; };
  assert.match(await issue('2026-12-09'), /^F-\d{4}-2026$/, 'old format until the last number is set');
  assert.equal(ok(await put('numerotation-factures', { dernier: 664 })).dernier, 664);
  assert.equal(await issue('2026-12-09'), '2612-F-00665');
  assert.equal(await issue('2027-01-05'), '2701-F-00666');
  assert.equal((await put('numerotation-factures', { dernier: 600 })).status, 409);
});
