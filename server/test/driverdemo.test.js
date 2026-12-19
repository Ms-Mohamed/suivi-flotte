// Instance de démonstration : /auth/driver-demo n'existe que si DRIVER_DEMO=1, et ne connecte qu'au chauffeur démo.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { boot, close } from './helpers.js';
import { User } from '../src/models.js';
import { hash } from '../src/auth.js';
import { DRIVER_DEMO_EMAIL } from '../src/routes.js';

let app, token;
before(async () => { const b = await boot(); app = b.app; token = b.token; });
after(async () => { delete process.env.DRIVER_DEMO; await close(); });

test('disabled by default: 404 and no token', async () => {
  delete process.env.DRIVER_DEMO;
  const r = await request(app).post('/api/auth/driver-demo');
  assert.equal(r.status, 404); assert.equal(r.body.token, undefined);
});

test('enabled but no demo driver account: 404, never falls back to another account', async () => {
  process.env.DRIVER_DEMO = '1';
  const r = await request(app).post('/api/auth/driver-demo');
  assert.equal(r.status, 404); assert.equal(r.body.token, undefined);
});

test('enabled: signs in only as the demo driver, who is confined to the driver API', async () => {
  process.env.DRIVER_DEMO = '1';
  const emp = (await request(app).post('/api/rh/employes').set({ Authorization: `Bearer ${token}` }).send({ matricule: 'D01', nom: 'Chauffeur Démo', poste: 'Chauffeur' })).body._id;
  await User.create({ email: DRIVER_DEMO_EMAIL, nom: 'Chauffeur Démo', role: 'chauffeur', employe: emp, passwordHash: await hash('x'.repeat(24)) });
  const r = await request(app).post('/api/auth/driver-demo');
  assert.equal(r.status, 200); assert.equal(r.body.user.role, 'chauffeur');
  const H = { Authorization: `Bearer ${r.body.token}` };
  assert.equal((await request(app).get('/api/driver/me').set(H)).status, 200);
  assert.equal((await request(app).get('/api/trucks').set(H)).status, 403, 'demo driver cannot read the office data');
});
