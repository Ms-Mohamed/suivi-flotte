// Une seule saisie par information : parcours / camion / chauffeur dans les trajets du dossier,
// frais de route dans les dépenses du chauffeur, chauffeur du camion dans RH (« Camion affecté »).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { boot, close } from './helpers.js';
import { headerFromTrips, missionCost } from '../src/biz/commercial.js';
import { Operation, Truck } from '../src/models.js';

const today = new Date().toISOString().slice(0, 10);
let app, A, t1, t2, cl, emp;
const H = (t) => ({ Authorization: `Bearer ${t}` });
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
const post = (p, body) => request(app).post(`/api/${p}`).set(A).send(body);
const put = (p, body) => request(app).put(`/api/${p}`).set(A).send(body);
const get = (p) => request(app).get(`/api/${p}`).set(A);
const del = (p) => request(app).delete(`/api/${p}`).set(A);
const FRAIS_ROUTE = '61430000';
const VENTES = '71210000';

before(async () => {
  const b = await boot(); app = b.app; A = H(b.token);
  t1 = ok(await post('trucks', { immatriculation: '70001-A-1' }), 201)._id;
  t2 = ok(await post('trucks', { immatriculation: '70002-B-2' }), 201)._id;
  cl = ok(await post('clients', { nom: 'Client Parcours' }), 201)._id;
  emp = ok(await post('rh/employes', { matricule: 'D01', nom: 'Samir Route', poste: 'Chauffeur', truck: t1 }), 201)._id;
});
after(close);

const trip = (over = {}) => ({ depart: 'Tanger', arrivee: 'Casablanca', dateDepart: today, dateArrivee: today, kmCamion: 350, kmClient: 340, truck: t1, chauffeur: emp, ...over });

test('headerFromTrips: first departure, last arrival, summed client km, first truck', () => {
  const b = headerFromTrips({ type: 'interne', trajets: [trip({ arrivee: 'Rabat', kmClient: 250 }), trip({ depart: 'Rabat', arrivee: 'Agadir', dateArrivee: '2099-01-02', kmClient: 600, truck: t2 })] });
  assert.equal(b.villeCharge, 'Tanger');
  assert.equal(b.villeDecharge, 'Agadir');
  assert.equal(b.dateDechargement, '2099-01-02');
  assert.equal(b.distance, 850);
  assert.equal(b.truck, t1);
  assert.equal(b.chauffeur, emp);
});

test('headerFromTrips: subcontracted trips drop our truck, driver and trailer', () => {
  const b = headerFromTrips({ type: 'soustraite', trajets: [trip({ remorque: 'R-1' })] });
  assert.equal(b.trajets[0].truck, null);
  assert.equal(b.trajets[0].chauffeur, null);
  assert.equal(b.trajets[0].remorque, '');
  assert.equal(b.villeCharge, 'Tanger');
});

test('headerFromTrips: no trip leaves the body untouched', () => {
  const b = headerFromTrips({ type: 'interne', trajets: [], villeCharge: 'Fes' });
  assert.equal(b.villeCharge, 'Fes');
});

test('missionCost counts driver expenses of each trip', () => {
  assert.equal(missionCost({ fraisDossier: [{ montant: 100 }], trajets: [{ depensesChauffeur: 250 }, { depensesChauffeur: 50 }] }, 40), 440);
});

test('a dossier saved with trips only gets its header, truck and driver from the trips', async () => {
  const m = ok(await post('missions', { client: cl, dateMission: today, statut: 'planifiee', tonnage: 20, prixUnitaire: 100, trajets: [trip()] }), 201);
  const d = ok(await get(`missions/${m._id}`));
  assert.equal(d.villeCharge, 'Tanger');
  assert.equal(d.villeDecharge, 'Casablanca');
  assert.equal(d.distance, 340);
  assert.equal(d.truck._id, t1);
  assert.equal(d.chauffeur._id, emp);
});

test('header fields sent by the client are overridden by the trips', async () => {
  const m = ok(await post('missions', { client: cl, dateMission: today, villeCharge: 'Oujda', truck: t2, trajets: [trip()] }), 201);
  assert.equal(m.villeCharge, 'Tanger');
  assert.equal(m.truck?._id || m.truck, t1);
});

test('finished dossier: revenue on the trip truck with truck km, driver expenses as route costs on each trip truck', async () => {
  const m = ok(await post('missions', { client: cl, dateMission: today, statut: 'terminee', mode: 'forfait', prixForfait: 5000,
    trajets: [trip({ depensesChauffeur: 300 }), trip({ depart: 'Casablanca', arrivee: 'Agadir', kmCamion: 500, kmClient: 480, truck: t2, depensesChauffeur: 120 })] }), 201);
  const ops = await Operation.find({ 'meta.missionId': String(m._id) }).lean();
  const vente = ops.find((o) => o.code === VENTES);
  assert.equal(String(vente.truck), t1);
  assert.equal(vente.km, 850);
  const route = ops.filter((o) => o.code === FRAIS_ROUTE).map((o) => [String(o.truck), o.montant]).sort();
  assert.deepEqual(route, [[t1, 300], [t2, 120]].sort());
  assert.equal(m.coutTotal, 420);
});

test('truck form no longer overwrites the driver; HR assignment sets it', async () => {
  assert.equal((await Truck.findById(t1).lean()).chauffeur, 'Samir Route');
  ok(await put(`trucks/${t1}`, { immatriculation: '70001-A-1', marque: 'Volvo' }));
  assert.equal((await Truck.findById(t1).lean()).chauffeur, 'Samir Route');
  ok(await put(`rh/employes/${emp}`, { matricule: 'D01', nom: 'Samir Route', poste: 'Chauffeur', truck: t2 }));
  assert.equal((await Truck.findById(t1).lean()).chauffeur, '');
  assert.equal((await Truck.findById(t2).lean()).chauffeur, 'Samir Route');
});

test('deleting the employee clears the truck driver', async () => {
  const e = ok(await post('rh/employes', { matricule: 'D02', nom: 'Temp Driver', truck: t1 }), 201);
  assert.equal((await Truck.findById(t1).lean()).chauffeur, 'Temp Driver');
  ok(await del(`rh/employes/${e._id}`));
  assert.equal((await Truck.findById(t1).lean()).chauffeur, '');
});
