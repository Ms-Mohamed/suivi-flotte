// Appairage des téléphones : un code à 6 caractères (envoyé par WhatsApp) ouvre la session du chauffeur ; elle dure tant que son dossier est ouvert.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { boot, close } from './helpers.js';
import { User } from '../src/models.js';
import { hash } from '../src/auth.js';

const today = new Date().toISOString().slice(0, 10);
let app, A, emp, empNoDossier, dossier;
const H = (t) => ({ Authorization: `Bearer ${t}`, 'X-Confirm-Caisse': '1' });
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
const post = (p, body, who = A) => request(app).post(`/api/${p}`).set(who).send(body);
const get = (p, who = A) => request(app).get(`/api/${p}`).set(who);
const del = (p, who = A) => request(app).delete(`/api/${p}`).set(who);
const pairWith = (code) => request(app).post('/api/auth/pair').send({ code });
const missions = () => mongoose.connection.collection('missions');
const setMission = (set) => missions().updateOne({ _id: new mongoose.Types.ObjectId(dossier._id) }, { $set: set });
/** Génère un code pour le chauffeur et l'utilise : renvoie l'en-tête d'autorisation du téléphone. */
async function pairPhone(employe = emp) {
  const p = ok(await post('driver-pairings', { employe }), 201);
  const r = ok(await pairWith(p.code));
  return { H: { Authorization: `Bearer ${r.token}` }, token: r.token, pairing: p };
}

before(async () => {
  const b = await boot(); app = b.app; A = H(b.token);
  const truck = ok(await post('trucks', { immatriculation: '5028-D-40' }), 201)._id;
  const cl = ok(await post('clients', { nom: 'Client Export' }), 201)._id;
  emp = ok(await post('rh/employes', { matricule: 'C01', nom: 'Karim Driver', poste: 'Chauffeur', telephone: '0661 23 45 67', truck }), 201)._id;
  empNoDossier = ok(await post('rh/employes', { matricule: 'C02', nom: 'Sans Dossier', poste: 'Chauffeur' }), 201)._id;
  dossier = ok(await post('missions', { client: cl, dateMission: today, mode: 'km', prixKm: 12, tva: 20, statut: 'planifiee', truck,
    trajets: [{ truck, chauffeur: emp, depart: 'Tanger', arrivee: 'Rotterdam', dateDepart: today, avance: 1500, avanceMode: 'especes' }] }), 201);
});
after(async () => { await close(); });

test('office creates a 6-character code, a link and a WhatsApp link for a driver with an open dossier', async () => {
  const p = ok(await post('driver-pairings', { employe: emp, mission: dossier._id }), 201);
  assert.match(p.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.ok(p.link.endsWith(`/?code=${p.code}`), p.link);
  assert.match(p.whatsapp, /^https:\/\/wa\.me\/212661234567\?text=/);
  assert.ok(decodeURIComponent(p.whatsapp).includes(p.link), 'the message carries the link');
});

test('a driver without an open dossier gets no code', async () => {
  assert.equal((await post('driver-pairings', { employe: empNoDossier })).status, 400);
  assert.equal((await post('driver-pairings', { employe: 'x' })).status, 400);
});

test('only office staff who can write may create or cancel codes', async () => {
  await User.create({ email: 'lect@t.ma', role: 'lecture', passwordHash: await hash('motdepasse-12') });
  const t = (await request(app).post('/api/auth/login').send({ email: 'lect@t.ma', password: 'motdepasse-12' })).body.token;
  assert.equal((await post('driver-pairings', { employe: emp }, H(t))).status, 403);
  assert.equal((await get('driver-pairings', H(t))).status, 200, 'reading the list is allowed');
  assert.equal((await request(app).post('/api/driver-pairings').send({ employe: emp })).status, 401);
});

test('the code opens a driver session confined to the driver API; it works once only', async () => {
  const p = ok(await post('driver-pairings', { employe: emp }), 201);
  const r = ok(await pairWith(p.code.toLowerCase()), 200);   // casse et espaces sans importance
  assert.equal(r.user.role, 'chauffeur'); assert.ok(r.token);
  const D = { Authorization: `Bearer ${r.token}` };
  const me = ok(await get('driver/me', D));
  assert.equal(me.employe.nom, 'Karim Driver'); assert.equal(me.missions.length, 1);
  assert.equal((await get('trucks', D)).status, 403, 'the driver cannot read the office data');
  assert.equal((await pairWith(p.code)).status, 400, 'a used code is dead');
});

test('wrong, malformed or empty codes are refused with the same message', async () => {
  const a = await pairWith('ZZZZZZ'); const b = await pairWith('abc'); const c = await request(app).post('/api/auth/pair').send({});
  for (const r of [a, b, c]) assert.equal(r.status, 400);
  assert.equal(a.body.error, b.body.error);
});

test('the session is a long-lived key: it is not tied to the 7-day login', async () => {
  const { token } = await pairPhone();
  const exp = JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).exp;
  assert.ok(exp - Date.now() / 1000 > 300 * 86400, 'valid for months, closed by the dossier instead');
});

test('pairing a new phone replaces the previous one (one phone per driver)', async () => {
  const first = await pairPhone(); ok(await get('driver/me', first.H));
  const second = await pairPhone();
  const r = await get('driver/me', first.H);
  assert.equal(r.status, 401); assert.equal(r.body.code, 'session_closed');
  ok(await get('driver/me', second.H));
});

test('a new code cancels the unused previous one', async () => {
  const p1 = ok(await post('driver-pairings', { employe: emp }), 201);
  const p2 = ok(await post('driver-pairings', { employe: emp }), 201);
  assert.notEqual(p1.code, p2.code);
  assert.equal((await pairWith(p1.code)).status, 400);
  assert.equal((await pairWith(p2.code)).status, 200);
});

test('the office can unpair a phone: it stops working at once', async () => {
  const ph = await pairPhone(); ok(await get('driver/me', ph.H));
  const list = ok(await get('driver-pairings')).items.find((i) => i.employe._id === emp);
  assert.equal(list.etat, 'paired'); assert.ok(list.pairedAt);
  ok(await del(`driver-pairings/${list._id}`));
  const r = await get('driver/me', ph.H);
  assert.equal(r.status, 401); assert.equal(r.body.code, 'session_closed');
  const after = ok(await get('driver-pairings')).items.find((i) => i.employe._id === emp);
  assert.ok(!after || after.etat === 'none');
});

test('pending codes are listed so the office can send them again', async () => {
  const p = ok(await post('driver-pairings', { employe: emp }), 201);
  const item = ok(await get('driver-pairings')).items.find((i) => i.employe._id === emp);
  assert.equal(item.etat, 'pending'); assert.equal(item.code, p.code); assert.ok(item.whatsapp.includes('wa.me'));
});

test('the session closes when the dossier is finished (after a short grace to finish sending)', async () => {
  const ph = await pairPhone(); ok(await get('driver/me', ph.H));
  await setMission({ statut: 'terminee', updatedAt: new Date() });
  ok(await get('driver/me', ph.H));   // moins de 3 h : il peut finir d'envoyer son dernier rapport
  await setMission({ updatedAt: new Date(Date.now() - 4 * 3600 * 1000) });
  const r = await get('driver/me', ph.H);
  assert.equal(r.status, 401); assert.equal(r.body.code, 'session_closed');
  assert.equal((await post('driver-pairings', { employe: emp })).status, 400, 'no open dossier: no new code');
});

test('a cancelled dossier closes the session immediately and a new dossier needs a new code', async () => {
  await setMission({ statut: 'planifiee' });
  const ph = await pairPhone(); ok(await get('driver/me', ph.H));
  await setMission({ statut: 'annulee' });
  assert.equal((await get('driver/me', ph.H)).status, 401);
  await setMission({ statut: 'en_cours' });
  assert.equal((await get('driver/me', ph.H)).status, 401, 'a closed session stays closed even if the dossier reopens');
  const again = await pairPhone(); ok(await get('driver/me', again.H));
});

test('normal logins (office, e-mail drivers) are not affected by pairing', async () => {
  const me = await request(app).get('/api/auth/me').set(A);
  assert.equal(me.status, 200);
});
