// Application chauffeur « live » : événements génériques, envoi rejouable sans doublon, tronçons d'un même dossier entre deux chauffeurs.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { boot, close } from './helpers.js';
import { DriverLog, Mission } from '../src/biz/models.js';
import { getSettings } from '../src/models.js';
import { localDate } from '../../shared/calc.js';

const tmp = path.join(os.tmpdir(), `sf-driverlive-${Date.now()}`);
process.env.UPLOAD_DIR = path.join(tmp, 'up');
const today = localDate();
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
let app, A, S, NAT, INT, t1, t2, empNat, empInt, dossier;
const H = (t) => ({ Authorization: `Bearer ${t}`, 'X-Confirm-Caisse': '1' });
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
const post = (p, body, who = A) => request(app).post(`/api/${p}`).set(who).send(body);
const get = (p, who = A) => request(app).get(`/api/${p}`).set(who);
const upload = (p, buf, name, who = A) => request(app).post(`/api/${p}`).set(who).set('Content-Type', 'application/octet-stream').set('X-Filename', name).send(buf);
const login = async (email, password) => H((await request(app).post('/api/auth/login').send({ email, password })).body.token);

before(async () => {
  const b = await boot(); app = b.app; A = H(b.token);
  ok(await post('users', { email: 's@t.ma', nom: 'saisie', role: 'saisie', password: 'motdepasse-12' }), 201);
  S = await login('s@t.ma', 'motdepasse-12');
  t1 = ok(await post('trucks', { immatriculation: '67890-C-1' }), 201)._id;
  t2 = ok(await post('trucks', { immatriculation: '12345-A-6' }), 201)._id;
  const cl = ok(await post('clients', { nom: 'Textiles Atlas' }), 201)._id;
  empNat = ok(await post('rh/employes', { matricule: 'N01', nom: 'Hassan National', poste: 'Chauffeur', truck: t1, telephone: '+212600000002' }), 201)._id;
  empInt = ok(await post('rh/employes', { matricule: 'I01', nom: 'Karim International', poste: 'Chauffeur', truck: t2, telephone: '+212600000001' }), 201)._id;
  dossier = ok(await post('missions', {
    client: cl, dateMission: today, mode: 'km', prixKm: 12, tva: 20, statut: 'en_cours', truck: t1,
    trajets: [
      { truck: t1, chauffeur: empNat, depart: 'Casablanca', arrivee: 'Tanger Med', dateDepart: today, dateArrivee: today, avance: 500, avanceMode: 'especes' },
      { truck: t2, chauffeur: empInt, depart: 'Tanger Med', arrivee: 'Madrid', dateDepart: today, dateArrivee: today, avance: 2000, avanceMode: 'especes' },
    ],
  }, S), 201);
  ok(await post('users', { email: 'nat@t.ma', nom: 'Hassan', role: 'chauffeur', employe: empNat, password: 'motdepasse-12' }), 201);
  ok(await post('users', { email: 'int@t.ma', nom: 'Karim', role: 'chauffeur', employe: empInt, password: 'motdepasse-12' }), 201);
  NAT = await login('nat@t.ma', 'motdepasse-12'); INT = await login('int@t.ma', 'motdepasse-12');
});
after(async () => { await close(); await fs.rm(tmp, { recursive: true, force: true }); });

test('one dossier, two drivers: each sees its own leg, the leg count and the other driver', async () => {
  const n = ok(await get('driver/me', NAT)).missions[0];
  assert.equal(n.leg, 1); assert.equal(n.legs, 2); assert.equal(n.avance, 500);
  assert.deepEqual(n.autres.map((x) => [x.leg, x.chauffeur, x.depart, x.arrivee, x.tel]), [[2, 'Karim International', 'Tanger Med', 'Madrid', '+212600000001']]);
  const i = ok(await get('driver/me', INT)).missions[0];
  assert.equal(i.leg, 2); assert.equal(i.legs, 2); assert.equal(i.avance, 2000);
  assert.deepEqual([n.type, i.type], ['maroc', 'mixte'], 'the phone knows who is national');
  assert.equal(i.autres[0].chauffeur, 'Hassan National'); assert.equal(i.autres[0].leg, 1);
  assert.equal(i.trajets.length, 1, 'a driver only gets its own legs in "trajets"');
});

test('generic event: stored with its action and data, visible to the office, validated without booking anything', async () => {
  const body = { type: 'evenement', action: 'handover', mission: dossier._id, km: 99000, note: 'Scellé abîmé', data: { sens: 'give', scelle: '0458213', ok: false, problemes: ['seal', 'tires'] } };
  const log = ok(await post('driver/logs', body, NAT), 201);
  assert.equal(log.type, 'evenement'); assert.equal(log.action, 'handover'); assert.equal(log.data.scelle, '0458213'); assert.deepEqual(log.data.problemes, ['seal', 'tires']);
  const office = ok(await get('driver-logs')).items.find((x) => x._id === log._id);
  assert.equal(office.action, 'handover'); assert.equal(office.employe.nom, 'Hassan National');
  const v = ok(await post(`driver-logs/${log._id}/valider`, {}, S));
  assert.equal(v.ok, true); assert.ok(!v.operation, 'an event never creates an accounting operation');
});

test('generic event validation: action required, bounded data, no nested objects', async () => {
  assert.equal((await post('driver/logs', { type: 'evenement', data: {} }, NAT)).status, 400);
  assert.equal((await post('driver/logs', { type: 'evenement', action: 'Bad Action!' }, NAT)).status, 400);
  assert.equal((await post('driver/logs', { type: 'evenement', action: 'x', data: { a: 'y'.repeat(301) } }, NAT)).status, 400);
  assert.equal((await post('driver/logs', { type: 'evenement', action: 'x', data: { a: { b: 1 } } }, NAT)).status, 400);
  const many = Object.fromEntries(Array.from({ length: 31 }, (_, k) => [`k${k}`, 1]));
  assert.equal((await post('driver/logs', { type: 'evenement', action: 'x', data: many }, NAT)).status, 400);
});

test('a retried send with the same clientId never creates a duplicate; ids are scoped per driver', async () => {
  const body = { type: 'evenement', action: 'message', clientId: 'c-123', data: { texte: 'je suis en retard' } };
  const first = ok(await post('driver/logs', body, INT), 201);
  const again = ok(await post('driver/logs', body, INT), 200);
  assert.equal(again._id, first._id);
  const other = ok(await post('driver/logs', body, NAT), 201);
  assert.notEqual(other._id, first._id, 'another driver may reuse the same clientId');
  const mine = ok(await get('driver/logs', INT)).items.filter((l) => l.clientId === 'c-123');
  assert.equal(mine.length, 1);
});

test('existing log types keep working and a photo still attaches to an event', async () => {
  const deb = ok(await post('driver/logs', { type: 'debut', km: 120500, reservoir: 0, moment: 'depart' }, INT), 201);
  assert.equal(deb.type, 'debut');
  const ev = ok(await post('driver/logs', { type: 'evenement', action: 'sos', clientId: 'sos-1', note: 'Panne', data: { genre: 'breakdown', roule: false } }, INT), 201);
  const withPhoto = ok(await upload(`driver/logs/${ev._id}/photos`, JPG, 'sos.jpg', INT));
  assert.equal(withPhoto.photos.length, 1);
  assert.equal((await post('driver/logs', { type: 'debut', km: 0 }, INT)).status, 400);
});

test('a national driver arriving at the port on export ends his trip in Tanger Med by himself; cancelling the entry takes it back', async () => {
  const demain = new Date(Date.parse(`${today}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
  const creer = async (trajet) => ok(await post('missions', { client: dossier.client?._id || dossier.client, dateMission: today, mode: 'km', prixKm: 12, tva: 20, statut: 'en_cours', truck: t1, trajets: [{ truck: t1, chauffeur: empNat, depart: 'Casablanca', dateDepart: today, avanceMode: 'especes', ...trajet }] }, S), 201)._id;
  const arrive = async (mission, sens) => ok(await post('driver/logs', { type: 'evenement', action: 'port', mission, data: { sens, port: 'Tanger Med' } }, NAT), 201)._id;
  const lire = async (id) => { const m = await Mission.findById(id).lean(); return [m.trajets[0].arrivee, m.trajets[0].dateArrivee || '', m.villeDecharge]; };
  const a = await creer({ zone: 'maroc' });
  await arrive(a, 'Import'); assert.deepEqual(await lire(a), ['', '', ''], 'import: he starts from the port');
  const log = await arrive(a, 'Export'); assert.deepEqual(await lire(a), ['Tanger Med', today, 'Tanger Med']);
  await arrive(a, 'Export'); assert.deepEqual(await lire(a), ['Tanger Med', today, 'Tanger Med'], 'sent twice: nothing changes');
  ok(await request(app).delete(`/api/driver/logs/${log}`).set(NAT)); assert.deepEqual(await lire(a), ['', '', ''], 'cancelled');
  const b = await creer({ arrivee: 'Fès' }); await arrive(b, 'Export'); assert.deepEqual(await lire(b), ['Fès', '', 'Fès'], 'another destination chosen by the office is kept');
  const c = await creer({ zone: 'mixte' }); await arrive(c, 'Export'); assert.deepEqual(await lire(c), ['', '', ''], 'not a national trip');
  const d = await creer({ zone: 'maroc', dateDepart: demain }); await arrive(d, 'Export'); assert.deepEqual(await lire(d), ['Tanger Med', '', 'Tanger Med'], 'never an arrival before the departure');
  await Mission.deleteMany({ _id: { $in: [a, b, c, d] } });
});

test('a driver can cancel a recent entry (and its photos), but not a validated, old or foreign one', async () => {
  const ev = ok(await post('driver/logs', { type: 'evenement', action: 'message', clientId: 'del-1', data: { texte: 'oups' } }, NAT), 201);
  ok(await upload(`driver/logs/${ev._id}/photos`, JPG, 'x.jpg', NAT));
  assert.equal((await request(app).delete(`/api/driver/logs/${ev._id}`).set(INT)).status, 404, 'another driver cannot delete it');
  assert.equal((await request(app).delete(`/api/driver/logs/${ev._id}`).set(S)).status, 403, 'office accounts use the office screens');
  ok(await request(app).delete(`/api/driver/logs/${ev._id}`).set(NAT));
  assert.ok(!ok(await get('driver-logs')).items.some((x) => x._id === ev._id));
  assert.equal((await request(app).delete(`/api/driver/logs/${ev._id}`).set(NAT)).status, 404, 'already gone');

  const v = ok(await post('driver/logs', { type: 'evenement', action: 'message', data: {} }, NAT), 201);
  ok(await post(`driver-logs/${v._id}/valider`, {}, S));
  assert.equal((await request(app).delete(`/api/driver/logs/${v._id}`).set(NAT)).status, 409, 'validated by the office');

  const old = ok(await post('driver/logs', { type: 'evenement', action: 'message', data: {} }, NAT), 201);
  await DriverLog.collection.updateOne({ _id: new mongoose.Types.ObjectId(old._id) }, { $set: { createdAt: new Date(Date.now() - 11 * 60000) } });
  assert.equal((await request(app).delete(`/api/driver/logs/${old._id}`).set(NAT)).status, 409, 'older than 10 minutes');
});

test('uploading the same photo name twice stores it once (safe retry)', async () => {
  const ev = ok(await post('driver/logs', { type: 'evenement', action: 'camion', clientId: 'ph-1', data: {} }, INT), 201);
  ok(await upload(`driver/logs/${ev._id}/photos`, JPG, 'ph-1-1.jpg', INT));
  const again = ok(await upload(`driver/logs/${ev._id}/photos`, JPG, 'ph-1-1.jpg', INT));
  assert.equal(again.photos.length, 1);
  assert.equal(ok(await upload(`driver/logs/${ev._id}/photos`, JPG, 'ph-1-2.jpg', INT)).photos.length, 2);
});

test('the driver gets the office name and phone to call from the app', async () => {
  const s = await getSettings(); s.set('entreprise', { ...(s.entreprise || {}), telephone: '+212522000000' }); s.markModified('entreprise'); await s.save();
  const me = ok(await get('driver/me', NAT));
  assert.equal(me.bureau.telephone, '+212522000000');
  assert.ok(!('rib' in me.bureau) && !('ice' in me.bureau), 'no company banking or tax data leaks to drivers');
});

test('costs of an open dossier stay complete on the phone even after more than 100 other entries', async () => {
  const frais = ok(await post('driver/logs', { type: 'evenement', action: 'frais', montant: 77, mission: dossier._id, date: '2026-01-02', data: { genre: 'Parking', devise: 'dh' } }, INT), 201);
  const { DriverLog } = await import('../src/biz/models.js');
  await DriverLog.insertMany(Array.from({ length: 101 }, () => ({ type: 'evenement', action: 'message', employe: empInt, date: today, heure: '10:00' })));
  const items = ok(await get('driver/logs', INT)).items;
  assert.equal(items.filter((l) => l._id === frais._id).length, 1);
});
