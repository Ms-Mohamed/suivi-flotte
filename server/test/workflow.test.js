// Règles du flux métier : ce que l'application doit refuser (ou faire confirmer) pour que les comptes restent justes.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { boot, close } from './helpers.js';
import { Caisse, PrimeRetenue, ReleveBancaire, DriverLog, Mission } from '../src/biz/models.js';
import { Operation, User } from '../src/models.js';
import { hash } from '../src/auth.js';
import { CODE_GAZOLE } from '../../shared/calc.js';

const D = new Date().toISOString().slice(0, 10);
let app, A, t1, t2, cl, st, emp;
const post = (p, b, h = {}) => request(app).post(`/api/${p}`).set(A).set(h).send(b);
const put = (p, b) => request(app).put(`/api/${p}`).set(A).send(b);
const get = (p) => request(app).get(`/api/${p}`).set(A);
const del = (p) => request(app).delete(`/api/${p}`).set(A);
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
const CONFIRM = { 'X-Confirm-Caisse': '1' };
const trip = (over = {}) => ({ depart: 'Tanger', arrivee: 'Casa', dateDepart: D, dateArrivee: D, truck: t1, chauffeur: emp, kmCamion: 300, kmClient: 300, ...over });
const mission = (over = {}) => ({ client: cl, dateMission: D, statut: 'terminee', mode: 'forfait', prixForfait: 1000, tva: 20, trajets: [trip()], ...over });
const stMission = (coutST) => mission({ type: 'soustraite', sousTraitant: st, modeST: 'forfait', coutST });
async function invoiced(m) {
  const f = ok(await post('factures/depuis-missions', { client: cl, missionIds: [m] }), 201);
  ok(await post(`factures/${f._id}/emettre`, {}));
  return f._id;
}
const plein = async (km, montant = 1000) => ok(await post('carburant', { truck: t1, date: D, kmCompteur: km, litres: 100, prixLitre: montant / 100, montant }), 201).id;
const solde = async () => (await get('caisse')).body.kpis.solde;

before(async () => {
  const b = await boot(); app = b.app; A = { Authorization: `Bearer ${b.token}` };
  t1 = ok(await post('trucks', { immatriculation: '90001-A-1' }), 201)._id;
  t2 = ok(await post('trucks', { immatriculation: '90002-B-2' }), 201)._id;
  cl = ok(await post('clients', { nom: 'Client Flux' }), 201)._id;
  st = ok(await post('sous-traitants', { nom: 'ST Flux' }), 201)._id;
  emp = ok(await post('rh/employes', { nom: 'Chauffeur Flux', truck: t1 }), 201)._id;
});
after(close);

test('avoir: limited to what the client still owes', async () => {
  const f = await invoiced(ok(await post('missions', mission()), 201)._id);
  ok(await post('paiements', { facture: f, date: D, montant: 1000, mode: 'virement' }), 201);
  const tooBig = await post('avoirs', { facture: f, date: D, lignes: [{ designation: 'Remise', qte: 1, pu: 200, tva: 20 }] });
  assert.equal(tooBig.status, 400); assert.match(tooBig.body.error, /200 DHS maximum/);
  ok(await post('avoirs', { facture: f, date: D, lignes: [{ designation: 'Remise', qte: 1, pu: 100, tva: 20 }] }), 201);
  ok(await post('paiements', { facture: f, date: D, montant: 80, mode: 'virement' }), 201);   // facture soldée : 1000 + 120 d'avoir + 80
  const paid = await post('avoirs', { facture: f, date: D, lignes: [{ designation: 'Encore', qte: 1, pu: 1, tva: 20 }] });
  assert.equal(paid.status, 400); assert.match(paid.body.error, /déjà réglée/);
});

test('devis: deleting or cancelling its invoice re-opens the quote', async () => {
  const d = ok(await post('devis', { client: cl, date: D, lignes: [{ designation: 'x', qte: 1, pu: 10 }] }), 201)._id;
  const f = ok(await post(`devis/${d}/convertir`, {}), 201)._id;
  ok(await del(`factures/${f}`));
  assert.equal((await get(`devis/${d}`)).body.statut, 'accepte');
  const f2 = ok(await post(`devis/${d}/convertir`, {}), 201)._id;
  ok(await post(`factures/${f2}/emettre`, {})); ok(await post(`factures/${f2}/annuler`, {}));
  assert.equal((await get(`devis/${d}`)).body.statut, 'accepte');
});

test('achat with payments keeps its status and supplier', async () => {
  const f = ok(await post('fournisseurs', { nom: 'F1' }), 201)._id; const f2 = ok(await post('fournisseurs', { nom: 'F2' }), 201)._id;
  const body = { fournisseur: f, date: D, lignes: [{ designation: 'x', qte: 1, pu: 100 }] };
  const a = ok(await post('achats', body), 201)._id;
  ok(await post('paiements-fournisseurs', { achat: a, date: D, montant: 50, mode: 'virement' }), 201);
  assert.equal((await put(`achats/${a}`, { ...body, statut: 'brouillon' })).status, 409);
  assert.equal((await put(`achats/${a}`, { ...body, fournisseur: f2 })).status, 409);
  ok(await put(`achats/${a}`, { ...body, observation: 'ok' }));
});

test('subcontracted mission: paid amount protects cost, type, subcontractor and deletion', async () => {
  const m = ok(await post('missions', stMission(800)), 201)._id;
  ok(await post('paiements-st', { sousTraitant: st, mission: m, date: D, montant: 500, mode: 'virement' }), 201);
  assert.equal((await put(`missions/${m}`, stMission(100))).status, 400);
  assert.equal((await put(`missions/${m}`, mission())).status, 409);
  ok(await put(`missions/${m}`, stMission(500)));
  assert.equal((await del(`missions/${m}`)).status, 409);
});

test('linked costs: one mission per expense, none on an invoiced mission, kept in sync', async () => {
  const op = await plein(1000);
  const m1 = ok(await post('missions', mission()), 201)._id; const m2 = ok(await post('missions', mission()), 201)._id;
  ok(await put(`missions/${m1}/couts-lies`, { operationIds: [op] }));
  assert.equal((await put(`missions/${m2}/couts-lies`, { operationIds: [op] })).status, 409);
  assert.equal((await del(`operations/${op}`)).status, 409);
  ok(await put(`carburant/${op}`, { truck: t1, date: D, kmCompteur: 1000, litres: 100, prixLitre: 12, montant: 1200 }));
  assert.equal((await get(`missions/${m1}`)).body.coutsLies, 1200);
  await invoiced(m2);
  assert.equal((await put(`missions/${m2}/couts-lies`, { operationIds: [] })).status, 409);
});

test('fuel line charged to payroll cannot be deleted', async () => {
  const op = await plein(2000, 100);
  ok(await post(`carburant/${op}/transfert`, { employe: emp, type: 'retenue', montant: 50 }), 201);
  assert.equal((await del(`operations/${op}`)).status, 409);
  ok(await del(`carburant/${op}/transfert`));
  ok(await del(`operations/${op}`));
  assert.equal(await PrimeRetenue.countDocuments({ refId: op }), 0);
});

test('cash: a withdrawal that makes the balance negative needs confirmation', async () => {
  await Caisse.deleteMany({});
  ok(await post('caisse', { date: D, sens: 'entree', libelle: 'Fonds', montant: 100 }), 201);
  const r = await post('caisse', { date: D, sens: 'sortie', libelle: 'Achat', montant: 150 });
  assert.equal(r.status, 409); assert.equal(r.body.confirm, 'caisse'); assert.match(r.body.error, /-50/);
  ok(await post('caisse', { date: D, sens: 'sortie', libelle: 'Achat', montant: 80 }), 201);
  ok(await post('caisse', { date: D, sens: 'sortie', libelle: 'Achat', montant: 150 }, CONFIRM), 201);
  assert.equal(await solde(), -130);
  // Les autres sorties d'espèces passent par la même confirmation.
  assert.equal((await post('depenses', { date: D, categorie: 'Divers', libelle: 'x', montant: 10, mode: 'especes' })).body.confirm, 'caisse');
  ok(await post('depenses', { date: D, categorie: 'Divers', libelle: 'x', montant: 10, mode: 'virement' }), 201);
  assert.equal((await post('missions', mission({ trajets: [trip({ avance: 300, avanceMode: 'especes' })] }))).body.confirm, 'caisse');
  assert.equal((await post('rh/avances', { employe: emp, date: D, montant: 50 })).body.confirm, 'caisse');
});

test('salary advance in cash is a cash withdrawal; editing replaces it', async () => {
  await Caisse.deleteMany({});
  ok(await post('caisse', { date: D, sens: 'entree', libelle: 'Fonds', montant: 1000 }), 201);
  const av = ok(await post('rh/avances', { employe: emp, date: D, montant: 600 }), 201);
  assert.equal(av.mode, 'especes');
  assert.equal(await solde(), 400);
  ok(await put(`rh/avances/${av._id}`, { employe: emp, date: D, montant: 900 }));
  assert.equal(await solde(), 100);
  ok(await put(`rh/avances/${av._id}`, { employe: emp, date: D, montant: 900, mode: 'virement' }));
  assert.equal(await solde(), 1000);
  ok(await put(`rh/avances/${av._id}`, { employe: emp, date: D, montant: 900 }));
  ok(await del(`rh/avances/${av._id}`));
  assert.equal(await solde(), 1000);
});

test('invoice: only finished missions; delivery note: not for cancelled missions', async () => {
  const m = ok(await post('missions', mission({ statut: 'planifiee' })), 201)._id;
  const r = await post('factures', { client: cl, date: D, missions: [m], lignes: [{ designation: 'x', qte: 1, pu: 1 }] });
  assert.equal(r.status, 400); assert.match(r.body.error, /pas terminée/);
  const c = ok(await post('missions', mission({ statut: 'annulee' })), 201)._id;
  assert.equal((await post(`missions/${c}/bl`, {})).status, 409);
});

test('bank: a movement is matched once and must exist; re-import skips known lines', async () => {
  const f = await invoiced(ok(await post('missions', mission()), 201)._id);
  const p = ok(await post('paiements', { facture: f, date: D, montant: 100, mode: 'virement' }), 201)._id;
  const line = (libelle, id) => ({ date: D, libelle, montant: 100, sens: 'credit', pointe: true, lien: { type: 'paiement', id, libelle: 'p' } });
  ok(await post('releve-bancaire', line('a', p)), 201);
  assert.equal((await post('releve-bancaire', line('b', p))).status, 409);
  assert.equal((await post('releve-bancaire', line('c', '64b000000000000000000001'))).status, 404);
  const csv = Buffer.from(`date;libelle;montant\n${D};VIR CLIENT;100\n${D};VIR CLIENT;100\n${D};FRAIS;-5\n`);
  const imp = (buf) => request(app).post('/api/releve-bancaire/import').set(A).set('Content-Type', 'application/octet-stream').send(buf);
  assert.equal(ok(await imp(csv)).crees, 3);
  const again = ok(await imp(csv)); assert.equal(again.crees, 0); assert.equal(again.doublons, 3);
  assert.equal(await ReleveBancaire.countDocuments({ importKey: { $ne: '' } }), 3);
});

test('driver app: own trucks only; validating a fill-up already imported does not count it twice', async () => {
  await User.create({ email: 'drv@test.ma', nom: 'Drv', role: 'chauffeur', employe: emp, passwordHash: await hash('motdepasse1') });
  const token = (await request(app).post('/api/auth/login').send({ email: 'drv@test.ma', password: 'motdepasse1' })).body.token;
  const drv = (b) => request(app).post('/api/driver/logs').set({ Authorization: `Bearer ${token}` }).send(b);
  assert.equal((await drv({ type: 'plein', truck: t2, litres: 50, montant: 500 })).status, 403);
  const log = ok(await drv({ type: 'plein', truck: t1, litres: 200, montant: 2000, km: 5000 }), 201);
  // La facture carte carburant du même plein a déjà été importée.
  const imported = await Operation.create({ truck: t1, date: log.date, month: log.date.slice(0, 7), code: CODE_GAZOLE, montant: 2100, kind: 'plein', meta: { litres: 200, importKey: 'k1', source: 'externe' } });
  const v = ok(await post(`driver-logs/${log._id}/valider`, {}));
  assert.equal(v.fusion, true);
  assert.equal(await Operation.countDocuments({ kind: 'plein', truck: t1, date: log.date, 'meta.litres': 200 }), 1);
  assert.equal(String((await DriverLog.findById(log._id)).operation), String(imported._id));
});

test('excel import: only an admin can overwrite existing months', async () => {
  await User.create({ email: 'sai@test.ma', nom: 'Sai', role: 'saisie', passwordHash: await hash('motdepasse1') });
  const token = (await request(app).post('/api/auth/login').send({ email: 'sai@test.ma', password: 'motdepasse1' })).body.token;
  const r = await request(app).post('/api/import/apercu?ecraser=1').set({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' }).send(Buffer.from('x'));
  assert.equal(r.status, 403);
});

test('global costs: driver expenses are counted once', async () => {
  await Mission.deleteMany({});
  ok(await post('missions', mission({ trajets: [trip({ depensesChauffeur: 200 })] })), 201);
  const g = ok(await get(`couts/global?from=${D}&to=${D}`));
  assert.equal(g.totals.deplacement, 200);
  assert.equal(g.totals.shipments, 0);
});
