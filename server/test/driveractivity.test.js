// Fil d'activité des chauffeurs pour le bureau : ce qui est arrivé depuis la dernière vérification (alimente la fenêtre en bas à droite et le rafraîchissement automatique).
// Behaviour under test: GET /api/driver-activity (server/src/biz/driverApp.js). No existing test covers it (searched server/ for "driver-activity": none).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { boot, close } from './helpers.js';
import { User } from '../src/models.js';
import { hash } from '../src/auth.js';
import { localDate } from '../../shared/calc.js';

const tmp = path.join(os.tmpdir(), `sf-driveractivity-${Date.now()}`);
process.env.UPLOAD_DIR = path.join(tmp, 'up');
const today = localDate();
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
let app, A, D, emp, dossier;
const H = (t) => ({ Authorization: `Bearer ${t}`, 'X-Confirm-Caisse': '1' });
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
const post = (p, body, who = A) => request(app).post(`/api/${p}`).set(who).send(body);
const get = (p, who = A) => request(app).get(`/api/${p}`).set(who);
const upload = (p, buf, name, who) => request(app).post(`/api/${p}`).set(who).set('Content-Type', 'application/octet-stream').set('X-Filename', name).send(buf);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  const b = await boot(); app = b.app; A = H(b.token);
  const truck = ok(await post('trucks', { immatriculation: '5028-D-40' }), 201)._id;
  const cl = ok(await post('clients', { nom: 'Client Export' }), 201)._id;
  emp = ok(await post('rh/employes', { matricule: 'C01', nom: 'Karim Driver', poste: 'Chauffeur', truck }), 201)._id;
  dossier = ok(await post('missions', { client: cl, dateMission: today, mode: 'km', prixKm: 12, tva: 20, statut: 'planifiee', truck,
    trajets: [{ truck, chauffeur: emp, depart: 'Tanger', arrivee: 'Rotterdam', dateDepart: today, avance: 1500, avanceMode: 'especes' }] }), 201);
  ok(await post('users', { email: 'k@t.ma', nom: 'Karim', role: 'chauffeur', employe: emp, password: 'motdepasse-12' }), 201);
  D = H((await request(app).post('/api/auth/login').send({ email: 'k@t.ma', password: 'motdepasse-12' })).body.token);
});
after(async () => { await close(); await fs.rm(tmp, { recursive: true, force: true }); });

test('without a starting point it only returns the server time (no flood on first load)', async () => {
  const r = ok(await get('driver-activity'));
  assert.deepEqual(r.items, []); assert.ok(!Number.isNaN(Date.parse(r.now)));
  assert.deepEqual(ok(await get('driver-activity?since=not-a-date')).items, []);
});

test('a new entry shows up once, with the driver and the dossier', async () => {
  const since = ok(await get('driver-activity')).now; await sleep(15);
  const log = ok(await post('driver/logs', { type: 'evenement', action: 'message', note: 'Bonjour bureau', data: { texte: 'Bonjour bureau' }, mission: dossier._id }, D), 201);
  const r = ok(await get(`driver-activity?since=${encodeURIComponent(since)}`));
  assert.equal(r.items.length, 1);
  const it = r.items[0];
  assert.equal(it._id, log._id); assert.equal(it.isNew, true); assert.equal(it.newPhotos, 0);
  assert.equal(it.employe.nom, 'Karim Driver'); assert.equal(it.mission.ref, dossier.ref);
  assert.equal(it.action, 'message'); assert.equal(it.data.texte, 'Bonjour bureau');
  assert.equal(ok(await get(`driver-activity?since=${encodeURIComponent(r.now)}`)).items.length, 0, 'nothing new on the next check');
});

test('a photo added later is reported as new photos on the same entry, not as a new entry', async () => {
  const log = ok(await post('driver/logs', { type: 'evenement', action: 'sos', data: { genre: 'Panne', roule: false }, mission: dossier._id }, D), 201);
  const since = ok(await get('driver-activity')).now; await sleep(15);
  ok(await upload(`driver/logs/${log._id}/photos`, JPG, 'a.jpg', D));
  ok(await upload(`driver/logs/${log._id}/photos`, JPG, 'b.jpg', D));
  const r = ok(await get(`driver-activity?since=${encodeURIComponent(since)}`));
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].isNew, false); assert.equal(r.items[0].newPhotos, 2); assert.equal(r.items[0].photos, 2);
});

test('office actions on old entries (validation, comments) are not reported as driver activity', async () => {
  const log = ok(await post('driver/logs', { type: 'evenement', action: 'message', note: 'x', data: { texte: 'x' } }, D), 201);
  const since = ok(await get('driver-activity')).now; await sleep(15);
  ok(await post(`driver-logs/${log._id}/commentaire`, { texte: 'Bien reçu' }), 201);
  assert.equal(ok(await get(`driver-activity?since=${encodeURIComponent(since)}`)).items.length, 0);
});

test('only office users can read it', async () => {
  assert.equal((await get('driver-activity', D)).status, 403, 'a driver cannot');
  assert.equal((await request(app).get('/api/driver-activity')).status, 401);
  await User.create({ email: 'lect@t.ma', role: 'lecture', passwordHash: await hash('motdepasse-12') });
  const t = H((await request(app).post('/api/auth/login').send({ email: 'lect@t.ma', password: 'motdepasse-12' })).body.token);
  assert.equal((await get('driver-activity', t)).status, 200);
});
