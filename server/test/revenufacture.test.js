// Facture émise et payée → revenu du dossier et du camion.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { boot, close } from './helpers.js';
import { Mission } from '../src/biz/models.js';
import { Operation } from '../src/models.js';
import { rattraperRevenusFactures, repartirFacture } from '../src/biz/revenuDossier.js';

const D = '2026-12-10';
let app, entetes, client, truck;
const appel = async (verbe, p, b, attendu = 300) => {
  const r = await request(app)[verbe](`/api/${p}`).set(entetes).send(b);
  assert.ok(attendu === 300 ? r.status < 300 : r.status === attendu, `${p} ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};
const lire = (p) => appel('get', p), post = (p, b, s) => appel('post', p, b, s), put = (p, b) => appel('put', p, b);
const dossier = (o = {}) => post('missions', { client, dateMission: D, statut: 'terminee', mode: 'forfait', prixForfait: 0, tva: 0, trajets: [{ truck, depart: 'Tanger', arrivee: 'Madrid', dateDepart: D, dateArrivee: D, kmCamion: 900, kmClient: 0 }], ...o });
const revenus = async (id) => {
  const [m, fiche, r, t] = await Promise.all([lire(`missions/${id}`), lire(`entries/${truck}/2026-12`), lire(`rentabilite?from=${D}&to=${D}`), lire(`reports/turnover?from=${D}&to=${D}`)]);
  return [m.revenu, fiche.calc.A, r.kpis.revenu, r.parVehicule[0]?.produits ?? 0, t.totals.ca];
};
const partout = (v) => [v, v, v, v, v];
const ligne = (pu) => [{ designation: 'Transport', qte: 1, pu, tva: 0 }];
const vider = async () => { await Mission.deleteMany({}); await Operation.deleteMany({}); };

before(async () => {
  const b = await boot(); app = b.app; entetes = { ...b.auth(), 'X-Confirm-Caisse': '1' };
  client = (await post('clients', { nom: 'Client' }))._id; truck = (await post('trucks', { immatriculation: 'V-1' }))._id;
});
after(close);

test('dossier without a price, priced on the invoice, issued and paid: the revenue reaches the dossier and the truck', async () => {
  const m = await dossier();
  const f = await post('factures/depuis-missions', { client, missionIds: [m._id], date: D });
  await put(`factures/${f._id}`, { client, date: D, devise: 'EUR', taux: 10.8, missions: [m._id], lignes: [{ designation: 'Transport', qte: 1000, pu: 10.8, tva: 0, missionId: m._id }, { designation: 'PEAGE', qte: 100, pu: 10.8, tva: 0 }] });
  assert.deepEqual(await revenus(m._id), partout(0), 'a draft is not revenue yet');
  await post(`factures/${f._id}/emettre`);
  assert.deepEqual(await revenus(m._id), partout(11880));
  await post('paiements', { facture: f._id, date: D, montant: 11880, mode: 'virement' });
  assert.deepEqual(await revenus(m._id), partout(11880), 'paying does not count it twice');
  assert.equal(await Operation.countDocuments({ 'meta.missionId': m._id }), 1);
  await vider();
});

test('the invoice amount replaces the dossier price; credit note and cancellation follow', async () => {
  const m = await dossier({ prixForfait: 5000 });
  assert.deepEqual(await revenus(m._id), partout(5000));
  const f = await post('factures', { client, date: D, lignes: ligne(6000), missions: [m._id] });
  await post(`factures/${f._id}/emettre`);
  assert.deepEqual(await revenus(m._id), partout(6000));
  const a = await post('avoirs', { facture: f._id, date: D, motif: 'Retard', lignes: ligne(1000) });
  assert.deepEqual(await revenus(m._id), partout(5000));
  await appel('delete', `avoirs/${a._id}`);
  assert.deepEqual(await revenus(m._id), partout(6000));
  await post(`factures/${f._id}/annuler`);
  assert.deepEqual(await revenus(m._id), partout(5000), 'cancelled: back to the dossier price');
  await vider();
});

test('a handmade invoice already paid can be linked to its dossier afterwards, once', async () => {
  const m = await dossier();
  const f = await post('factures', { client, date: D, lignes: ligne(7000) });
  await post(`factures/${f._id}/emettre`);
  await post('paiements', { facture: f._id, date: D, montant: 7000, mode: 'virement' });
  assert.deepEqual(await revenus(m._id), partout(0));
  await post(`factures/${f._id}/dossiers`, { missions: [m._id] });
  assert.deepEqual(await revenus(m._id), partout(7000));
  await post(`factures/${f._id}/dossiers`, { missions: [m._id] }, 409);
  const autre = (await post('clients', { nom: 'Autre' }))._id, g = await post('factures', { client: autre, date: D, lignes: ligne(10) });
  await post(`factures/${g._id}/dossiers`, { missions: [m._id] }, 400);
  await vider();
});

test('invoices issued before this rule are caught up at startup, without duplicates', async () => {
  const m = await dossier();
  const f = await post('factures', { client, date: D, lignes: ligne(4000), missions: [m._id] });
  await post(`factures/${f._id}/emettre`);
  await Mission.updateOne({ _id: m._id }, { $unset: { montantFacture: 1 } }); await Operation.deleteMany({});
  await Promise.all([rattraperRevenusFactures(), rattraperRevenusFactures()]);
  assert.deepEqual(await revenus(m._id), partout(4000));
  await vider();
});

test('one invoice for several dossiers: common lines and discount are shared, rounding included', () => {
  const facture = { totalHT: 900, lignes: [{ qte: 1, pu: 600, missionId: 'a' }, { qte: 1, pu: 300, missionId: 'b' }, { qte: 1, pu: 100 }] };
  assert.deepEqual(repartirFacture({ facture, missions: [{ _id: 'a' }, { _id: 'b' }] }).map((x) => x.montant), [600, 300]);
  const trois = repartirFacture({ facture: { totalHT: 100, lignes: [{ qte: 1, pu: 100 }] }, missions: [{ _id: 'a' }, { _id: 'b' }, { _id: 'c' }] }).map((x) => x.montant);
  assert.deepEqual(trois, [33.33, 33.33, 33.34]);
  const avecLocation = { totalHT: 1000, lignes: [{ qte: 1, pu: 1000 }] };
  assert.deepEqual(repartirFacture({ facture: avecLocation, missions: [{ _id: 'a', totalHT: 700 }], locations: [{ _id: 'l', totalHT: 300 }] }).map((x) => x.montant), [700]);
});
