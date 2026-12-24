// Application chauffeurs ↔ projet : urgence = panne ouverte, frais validé = dépenses du dossier, début de service = dossier en cours, tableau de suivi du jour.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { boot, close } from './helpers.js';
import { Mission } from '../src/biz/models.js';
import { localDate } from '../../shared/calc.js';

const tmp = path.join(os.tmpdir(), `sf-driversuivi-${Date.now()}`);
process.env.UPLOAD_DIR = path.join(tmp, 'up');
const today = localDate();
let app, A, D, truck, emp, dossier;
const H = (t) => ({ Authorization: `Bearer ${t}`, 'X-Confirm-Caisse': '1' });
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
const post = (p, body, who = A) => request(app).post(`/api/${p}`).set(who).send(body);
const get = (p, who = A) => request(app).get(`/api/${p}`).set(who);

before(async () => {
  const b = await boot(); app = b.app; A = H(b.token);
  truck = ok(await post('trucks', { immatriculation: '5028-D-40' }), 201)._id;
  const cl = ok(await post('clients', { nom: 'Client Export' }), 201)._id;
  emp = ok(await post('rh/employes', { matricule: 'C01', nom: 'Karim Driver', poste: 'Chauffeur', truck }), 201)._id;
  dossier = ok(await post('missions', { client: cl, dateMission: today, mode: 'km', prixKm: 12, tva: 20, statut: 'planifiee', truck,
    trajets: [{ truck, chauffeur: emp, depart: 'Tanger', arrivee: 'Rotterdam', dateDepart: today, avance: 1500, avanceMode: 'especes' }] }), 201);
  ok(await post('users', { email: 'k@t.ma', nom: 'Karim', role: 'chauffeur', employe: emp, password: 'motdepasse-12' }), 201);
  D = H((await request(app).post('/api/auth/login').send({ email: 'k@t.ma', password: 'motdepasse-12' })).body.token);
});
after(async () => { await close(); await fs.rm(tmp, { recursive: true, force: true }); });

test('start of shift on a planned dossier puts it "en cours"', async () => {
  ok(await post('driver/logs', { type: 'debut', km: 120000, mission: dossier._id, clientId: 'c-debut' }, D), 201);
  assert.equal(ok(await get(`missions/${dossier._id}`)).statut, 'en_cours');
});

test('an emergency opens a breakdown on the truck, once, even when the phone resends it', async () => {
  const body = { type: 'evenement', action: 'sos', note: 'Moteur', data: { genre: 'Panne', roule: false }, clientId: 'c-sos' };
  ok(await post('driver/logs', body, D), 201); ok(await post('driver/logs', body, D));
  const pannes = ok(await get('pannes')).items.filter((p) => String(p.truck?._id ?? p.truck) === truck);
  assert.equal(pannes.length, 1);
  assert.equal(pannes[0].immobilise, true); assert.equal(pannes[0].statut, 'ouverte');
});

test('a validated expense adds to the driver costs of the dossier, only once', async () => {
  const log = ok(await post('driver/logs', { type: 'evenement', action: 'frais', montant: 85, mission: dossier._id, data: { genre: 'Triptyque', devise: 'dh' }, clientId: 'c-frais' }, D), 201);
  const before = ok(await get(`missions/${dossier._id}`)).coutTotal;
  ok(await post(`driver-logs/${log._id}/valider`, {}));
  const m = ok(await get(`missions/${dossier._id}`));
  assert.equal(m.trajets[0].depensesChauffeur, 85); assert.equal(m.coutTotal, before + 85);
  assert.equal((await post(`driver-logs/${log._id}/valider`, {})).status, 409);
  assert.equal(ok(await get(`missions/${dossier._id}`)).trajets[0].depensesChauffeur, 85);
});

test('daily monitoring: one card per driver with state, km, costs, advance left and open emergencies', async () => {
  const s = ok(await get('driver-suivi'));
  assert.equal(s.items.length, 1);
  const c = s.items[0];
  assert.equal(c.employe.nom, 'Karim Driver'); assert.equal(c.etat, 'en_service');
  assert.equal(c.kmDebut, 120000); assert.equal(c.frais, 85); assert.equal(c.reste, 1415); assert.equal(c.aValider, 0);
  assert.equal(c.urgences.length, 1); assert.equal(c.avance, 1500);
  assert.equal(s.kpis.urgences, 1);
  assert.equal((await get('driver-suivi', D)).status, 403, 'a driver cannot see the monitoring board');
});

test('office controls: validation is signed and dated, comments are signed, cannot be empty, and are office-only', async () => {
  const log = ok(await post('driver/logs', { type: 'plein', litres: 120, km: 120400, clientId: 'c-ctl' }, D), 201);
  const c = ok(await post(`driver-logs/${log._id}/commentaire`, { texte: '  Ticket illisible, merci de renvoyer  ' }), 201);
  assert.equal(c.commentaires.length, 1); assert.equal(c.commentaires[0].texte, 'Ticket illisible, merci de renvoyer'); assert.ok(c.commentaires[0].par && c.commentaires[0].at);
  assert.equal((await post(`driver-logs/${log._id}/commentaire`, { texte: '   ' })).status, 400);
  assert.equal((await post(`driver-logs/${log._id}/commentaire`, { texte: 'x' }, D)).status, 403, 'a driver cannot comment as the office');
  ok(await post(`driver-logs/${log._id}/valider`, {}));
  const l = ok(await get(`driver-logs?employe=${emp}`)).items.find((x) => x._id === log._id);
  assert.equal(l.valide, true); assert.ok(l.validation.par && l.validation.at); assert.equal(l.commentaires.length, 1);
});

test('a déplacement price is an expense: no truck, waits for the office, then refunded through the dossier once', async () => {
  const avant = (await Mission.findById(dossier._id).lean()).trajets[0].depensesChauffeur || 0;
  const suivi = async () => ok(await get('driver-suivi')).items.find((x) => x.employe._id === emp);
  const s0 = await suivi();
  const log = ok(await post('driver/logs', { type: 'evenement', action: 'deplacement', montant: 120, clientId: 'c-dep', data: { etape: 'depart', but: 'Je rentre chez moi', de: 'Tanger', vers: 'Fès', moyen: 'Bus / train', devise: 'dh', dossier: dossier.ref } }, D), 201);
  assert.equal(log.truck, null, 'he travels without the truck'); assert.ok(!log.mission);
  const s1 = await suivi(); assert.equal(s1.frais - s0.frais, 120); assert.equal(s1.aValider - s0.aValider, 1);
  ok(await post(`driver-logs/${log._id}/valider`, {}));
  assert.equal((await Mission.findById(dossier._id).lean()).trajets[0].depensesChauffeur - avant, 120);
  assert.equal((await post(`driver-logs/${log._id}/valider`, {})).status, 409);
  const autre = ok(await post('driver/logs', { type: 'evenement', action: 'deplacement', montant: 50, data: { etape: 'depart', dossier: 'D-1999-999' } }, D), 201);
  ok(await post(`driver-logs/${autre._id}/valider`, {}));
  assert.equal((await Mission.findById(dossier._id).lean()).trajets[0].depensesChauffeur - avant, 120, 'an unknown dossier changes nothing');
  const libre = ok(await post('driver/logs', { type: 'evenement', action: 'deplacement', montant: 0, data: { etape: 'depart', devise: 'dh', dossier: dossier.ref } }, D), 201);
  assert.equal((await suivi()).aValider, s0.aValider, 'a free trip has nothing to validate'); assert.ok(libre._id);
});
