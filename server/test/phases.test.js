// Phases 1 à 6 du menu « dashboard software » : dossiers, documents & alarmes, coûts, déplacement / caisse / TMSA, HV Holland, application chauffeurs.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { boot, close } from './helpers.js';
import { calcMission } from '../../shared/doc.js';

const tmp = path.join(os.tmpdir(), `sf-phases-${Date.now()}`);
process.env.UPLOAD_DIR = path.join(tmp, 'up');
const today = new Date().toISOString().slice(0, 10);
const addD = (n) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const PDF = Buffer.from('%PDF-1.4\n%test\n');
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
let app, A, S, L, t1, t2, cl, emp, dossier;
// Ces scénarios partent d'une caisse vide : les sorties d'espèces sont confirmées (cf. workflow.test.js pour la confirmation elle-même).
const H = (t) => ({ Authorization: `Bearer ${t}`, 'X-Confirm-Caisse': '1' });
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
const post = (p, body, who = A) => request(app).post(`/api/${p}`).set(who).send(body);
const put = (p, body, who = A) => request(app).put(`/api/${p}`).set(who).send(body);
const get = (p, who = A) => request(app).get(`/api/${p}`).set(who);
const del = (p, who = A) => request(app).delete(`/api/${p}`).set(who);
const upload = (p, buf, name, who = A) => request(app).post(`/api/${p}`).set(who).set('Content-Type', 'application/octet-stream').set('X-Filename', name).send(buf);
const login = async (email, password) => H((await request(app).post('/api/auth/login').send({ email, password })).body.token);

before(async () => {
  const b = await boot(); app = b.app; A = H(b.token);
  for (const [email, role] of [['s@t.ma', 'saisie'], ['l@t.ma', 'lecture']]) ok(await post('users', { email, nom: role, role, password: 'motdepasse-12' }), 201);
  S = await login('s@t.ma', 'motdepasse-12'); L = await login('l@t.ma', 'motdepasse-12');
  t1 = ok(await post('trucks', { immatriculation: '11223-A-1' }), 201)._id;
  t2 = ok(await post('trucks', { immatriculation: '44556-B-7' }), 201)._id;
  cl = ok(await post('clients', { nom: 'Client Export' }), 201)._id;
  emp = ok(await post('rh/employes', { matricule: 'C01', nom: 'Karim Driver', poste: 'Chauffeur', truck: t1 }), 201)._id;
});
after(async () => { await close(); await fs.rm(tmp, { recursive: true, force: true }); });

// ---------------- Phase 1 : dossiers ----------------
test('km pricing: km client × price per km', () => {
  assert.equal(calcMission({ mode: 'km', prixKm: 10, trajets: [{ kmClient: 100 }, { kmClient: 50 }], tva: 0 }).totalHT, 1500);
  assert.equal(calcMission({ mode: 'km', prixKm: 10, distance: 30, trajets: [], tva: 0 }).totalHT, 300);
});

test('a dossier holds trips, km camion / km client, costs and gets a D-number and a history', async () => {
  dossier = ok(await post('missions', {
    client: cl, dateMission: addD(-5), mode: 'km', prixKm: 12, tva: 20, statut: 'en_cours', truck: t1,
    trajets: [
      { truck: t1, chauffeur: emp, depart: 'Casablanca', arrivee: 'Tanger Med', dateDepart: addD(-5), dateArrivee: addD(-4), kmCamion: 360, kmClient: 340, avance: 1500, avanceMode: 'especes', depensesChauffeur: 1200 },
      { truck: t2, depart: 'Algeciras', arrivee: 'Rotterdam', dateDepart: addD(-3), dateArrivee: addD(-1), kmCamion: 2300, kmClient: 2250 },
    ],
    fraisDossier: [{ categorie: 'parking', montant: 80 }, { categorie: 'ma', montant: 300 }, { categorie: 'cmr', montant: 50 }, { categorie: 'tryptique', montant: 120 }],
  }, S), 201);
  assert.match(dossier.ref, /^D-\d{4}-\d{3}$/);
  assert.equal(dossier.totalHT, (340 + 2250) * 12);
  // 550 de frais du dossier + 1200 de dépenses du chauffeur (frais de route, saisis sur le trajet)
  assert.equal(dossier.coutTotal, 550 + 1200);
  assert.equal(dossier.marge, dossier.totalHT - 1750);
  assert.equal(dossier.historique.length, 1);
  assert.equal(dossier.historique[0].action, 'creation');
  const upd = ok(await put(`missions/${dossier._id}`, { ...dossier, client: cl, truck: t1, chauffeur: emp, observation: 'urgent', trajets: dossier.trajets.map((t) => ({ ...t, truck: t.truck?._id || t.truck, chauffeur: t.chauffeur?._id || t.chauffeur || null })) }, S));
  assert.equal(upd.historique.length, 2);
  assert.equal(upd.historique[1].par, 'saisie');
});

test('frais categories are validated', async () => {
  const r = await post('missions', { client: cl, dateMission: today, fraisDossier: [{ categorie: 'casino', montant: 5 }] }, S);
  assert.equal(r.status, 400);
});

test('trips report lists every trip with km camion, km client and difference', async () => {
  const b = ok(await get(`dossiers/trajets?from=${addD(-10)}&to=${today}`));
  assert.equal(b.items.length, 2);
  const first = b.items.find((x) => x.depart === 'Casablanca');
  assert.equal(first.kmCamion, 360); assert.equal(first.kmClient, 340); assert.equal(first.ecart, 20);
  assert.equal(first.chauffeur.nom, 'Karim Driver');
  assert.equal(b.totals.kmCamion, 2660);
});

test('dossier documents: upload, list, download, type check, roles, delete', async () => {
  const d = ok(await upload(`missions/${dossier._id}/documents?type=cmr`, PDF, 'cmr.pdf', S));
  assert.equal(d.documents.length, 1);
  assert.equal(d.documents[0].type, 'cmr');
  const docId = d.documents[0]._id;
  const f = await get(`missions/${dossier._id}/documents/${docId}`);
  assert.equal(f.status, 200); assert.equal(f.headers['content-type'], 'application/pdf');
  assert.equal((await upload(`missions/${dossier._id}/documents?type=cmr`, Buffer.from('hello'), 'fake.pdf', S)).status, 400);
  assert.equal((await upload(`missions/${dossier._id}/documents?type=bogus`, PDF, 'a.pdf', S)).status, 400);
  assert.equal((await upload(`missions/${dossier._id}/documents?type=cmr`, PDF, 'a.pdf', L)).status, 403);
  const all = ok(await get('dossiers/documents'));
  assert.equal(all.items.length, 1); assert.equal(all.items[0].ref, dossier.ref);
  ok(await del(`missions/${dossier._id}/documents/${docId}`, S));
  assert.equal(ok(await get(`missions/${dossier._id}`)).documents.length, 0);
});

test('diesel / toll / adblue of the trip period are suggested, then linked into the dossier costs', async () => {
  ok(await post('carburant', { truck: t1, date: addD(-4), kmCompteur: 1000, litres: 100, prixLitre: 12 }), 201);
  ok(await post('carburant', { truck: t1, date: addD(-30), kmCompteur: 800, litres: 50, prixLitre: 12 }), 201);
  ok(await post('operations', { truck: t2, date: addD(-2), lignes: [{ code: '61420000', montant: 90, note: 'Péage A4' }] }), 201);
  const s = ok(await get(`missions/${dossier._id}/couts-periode`));
  assert.equal(s.items.length, 2, JSON.stringify(s.items));
  assert.ok(s.items.every((o) => !o.lie));
  const d = ok(await put(`missions/${dossier._id}/couts-lies`, { operationIds: s.items.map((o) => o._id) }, S));
  assert.equal(d.coutsLies, 1290);
  assert.equal(d.coutTotal, 550 + 1200 + 1290);
  assert.equal(ok(await get(`missions/${dossier._id}/couts-periode`)).items.filter((o) => o.lie).length, 2);
  assert.equal((await put(`missions/${dossier._id}/couts-lies`, { operationIds: ['nope'] }, S)).status, 400);
});

test('turnover per dossier / week / month / truck / client', async () => {
  for (const group of ['dossier', 'week', 'month', 'truck', 'client']) {
    const b = ok(await get(`reports/turnover?group=${group}&from=${addD(-60)}&to=${today}`));
    assert.ok(b.items.length >= 1, group);
    assert.ok(b.totals.ca > 0, group);
  }
  const byClient = ok(await get(`reports/turnover?group=client&from=${addD(-60)}&to=${today}`));
  assert.equal(byClient.items[0].label, 'Client Export');
  assert.equal((await get('reports/turnover?group=planet')).status, 400);
});

test('two dossiers on one invoice', async () => {
  const d2 = ok(await post('missions', { client: cl, dateMission: today, mode: 'forfait', prixForfait: 1000, statut: 'terminee', truck: t2 }, S), 201);
  ok(await put(`missions/${dossier._id}`, { ...dossier, client: cl, truck: t1, chauffeur: emp, statut: 'terminee', trajets: dossier.trajets.map((t) => ({ ...t, truck: t.truck?._id || t.truck, chauffeur: t.chauffeur?._id || t.chauffeur || null })) }, S));
  const f = ok(await post('factures/depuis-missions', { client: cl, missionIds: [dossier._id, d2._id], date: today }, S), 201);
  assert.equal(f.missions.length, 2);
  const hist = ok(await get('dossiers/historique'));
  assert.ok(hist.items.length >= 3);
});

// ---------------- Phase 2 : documents & alarmes ----------------
test('driver and office documents with expiry alarms', async () => {
  const pass = ok(await post('documents-admin', { scope: 'chauffeur', employe: emp, type: 'passeport', numero: 'P123', dateExpiration: addD(10) }, S), 201);
  ok(await post('documents-admin', { scope: 'chauffeur', employe: emp, type: 'visa', dateExpiration: addD(-2) }, S), 201);
  ok(await post('documents-admin', { scope: 'bureau', type: 'licence_transport', dateExpiration: addD(25) }, S), 201);
  ok(await post('documents-admin', { scope: 'bureau', type: 'juridique', dateExpiration: addD(400) }, S), 201);
  assert.equal((await post('documents-admin', { scope: 'chauffeur', type: 'passeport' }, S)).status, 400);
  assert.equal((await post('documents-admin', { scope: 'bureau', type: 'passeport' }, S)).status, 400);
  ok(await upload(`documents-admin/${pass._id}/fichier`, JPG, 'pass.jpg', S));
  assert.equal(ok(await get(`documents-admin/${pass._id}`)).aFichier, true);
  const al = ok(await get('alertes-documents'));
  assert.equal(al.items.length, 3);
  assert.equal(al.kpis.expire, 1);
  assert.equal(ok(await get('alertes-documents?scope=chauffeur')).items.length, 2);
  assert.equal(ok(await get('documents-admin?scope=bureau')).items.length, 2);
});

// ---------------- Phase 3 : coûts ----------------
test('truck costs by type and all costs by category', async () => {
  ok(await post('operations', { truck: t1, date: today, lignes: [{ code: '61222000', montant: 2400, note: 'Pneus avant' }] }), 201);
  const m = today.slice(0, 7);
  const b = ok(await get(`couts/camions?from=${m}&to=${m}`));
  const row = b.items.find((x) => x.immatriculation === '11223-A-1');
  assert.equal(row.byCat.pneus, 2400);
  assert.ok(row.byCat.diesel >= 0);
  assert.equal((await get('couts/camions?from=2026-13&to=2026-01')).status, 400);
  const g = ok(await get(`couts/global?from=${addD(-60)}&to=${today}`));
  for (const k of ['office', 'trucks', 'shipments', 'deplacement', 'salary']) assert.ok(k in g.totals, k);
  assert.ok(g.totals.shipments >= 550);
  assert.equal(g.totals.deplacement, 1200);
});

test('fuel card invoices (Nieves / Shell / AS24): preview, import per truck, no duplicates', async () => {
  const csv = Buffer.from(`Date;Kenteken;Product;Liters;Bedrag\n${addD(-1)};11223-A-1;Diesel;200;2400\n${addD(-1)};11223-A-1;AdBlue;20;180\n${addD(-1)};44556-B-7;Péage autoroute;;95\n${addD(-1)};99999-Z-9;Diesel;10;120\n`);
  const p = ok(await upload('import-carburant/apercu?fournisseur=shell', csv, 'shell.csv', S));
  assert.equal(p.rows.length, 4);
  assert.deepEqual(p.rows.map((r) => r.categorie), ['diesel', 'adblue', 'peage', 'diesel']);
  assert.equal(p.rows[3].ok, false);
  const v = ok(await upload('import-carburant/valider?fournisseur=shell', csv, 'shell.csv', S));
  assert.equal(v.crees, 3);
  assert.equal(ok(await upload('import-carburant/valider?fournisseur=shell', csv, 'shell.csv', S)).crees, 0);
  const m = today.slice(0, 7);
  const row = ok(await get(`couts/camions?from=${addD(-1).slice(0, 7)}&to=${m}`)).items.find((x) => x.immatriculation === '11223-A-1');
  assert.equal(row.byCat.adblue, 180);
  assert.equal((await upload('import-carburant/apercu?fournisseur=total', csv, 'x.csv', S)).status, 400);
  assert.equal((await upload('import-carburant/valider?fournisseur=shell', csv, 'x.csv', L)).status, 403);
});

// ---------------- Phase 4 : déplacement, contrôle caisse, TMSA ----------------
test('deplacement overview per driver and dossier; cash advance goes to the cash book', async () => {
  const b = ok(await get(`deplacements?from=${addD(-60)}&to=${today}`));
  const k = b.parChauffeur.find((x) => x.nom === 'Karim Driver');
  assert.equal(k.avance, 1500); assert.equal(k.depenses, 1200); assert.equal(k.solde, 300);
  const caisse = ok(await get('caisse?limit=100'));
  assert.ok(caisse.items.some((c) => c.source === 'deplacement' && c.montant === 1500 && c.sens === 'sortie'));
});

test('bank statement lines can be matched against payments and cash', async () => {
  const line = ok(await post('releve-bancaire', { date: today, libelle: 'VIR CLIENT EXPORT', montant: 1500, sens: 'debit' }, S), 201);
  const sug = ok(await get(`releve-bancaire/${line._id}/suggestions`));
  assert.ok(sug.items.some((x) => x.type === 'caisse' && x.montant === 1500));
  const pointed = ok(await put(`releve-bancaire/${line._id}`, { ...line, pointe: true, lien: { type: sug.items[0].type, id: sug.items[0].id, libelle: sug.items[0].libelle } }, S));
  assert.equal(pointed.pointe, true);
  const list = ok(await get('releve-bancaire'));
  assert.equal(list.kpis.nonPointees, 0);
});

test('TMSA actions are linked to a dossier', async () => {
  const a = ok(await post('tmsa', { date: today, mission: dossier._id, type: 'inspection', description: 'Inspection citerne', responsable: 'QHSE' }, S), 201);
  assert.equal(a.mission.ref, dossier.ref);
  assert.equal((await post('tmsa', { date: today, type: 'inspection' }, S)).status, 400);
  assert.equal(ok(await get(`tmsa?mission=${dossier._id}`)).items.length, 1);
});

// ---------------- Phase 5 : HV Holland ----------------
test('HV Holland: carrier with alarms, dossier with selling / buying price and profit, invoice', async () => {
  const car = ok(await post('transporteurs', { nom: 'Trans NL BV', licence: 'EU-123', licenceExpiration: addD(5), assuranceExpiration: addD(200) }, S), 201);
  const d = ok(await post('hv/dossiers', { date: today, clientNom: 'Dutch Foods BV', transporteur: car._id, depart: 'Rotterdam', arrivee: 'Casablanca', modeVente: 'km', km: 2800, prixKm: 1.5, services: [{ libelle: 'Douane', montant: 150 }], prixAchat: 3200 }, S), 201);
  assert.match(d.ref, /^HV-\d{4}-\d{3}$/);
  assert.equal(d.prixVente, 2800 * 1.5 + 150);
  assert.equal(d.marge, 4350 - 3200);
  ok(await upload(`hv/dossiers/${d._id}/documents?type=bl_ferry`, PDF, 'bl.pdf', S));
  const f = ok(await post(`hv/dossiers/${d._id}/facturer`, {}, S));
  assert.match(f.facture.numero, /^HVF-\d{4}-\d{3}$/);
  assert.equal((await post(`hv/dossiers/${d._id}/facturer`, {}, S)).status, 409);
  assert.ok(ok(await get('alertes-documents')).items.some((x) => x.scope === 'transporteur'));
});

// ---------------- Phase 6 : application chauffeurs ----------------
test('driver app: a driver logs start km, a check with photo, a fill; the office reviews; the driver sees nothing else', async () => {
  ok(await post('users', { email: 'drv@t.ma', nom: 'Karim', role: 'chauffeur', employe: emp, password: 'motdepasse-12' }), 201);
  assert.equal((await post('users', { email: 'drv2@t.ma', nom: 'X', role: 'chauffeur', password: 'motdepasse-12' })).status, 400);
  const D = await login('drv@t.ma', 'motdepasse-12');
  const me = ok(await get('driver/me', D));
  assert.equal(me.employe.nom, 'Karim Driver');
  assert.equal(me.truck.immatriculation, '11223-A-1');
  ok(await post('driver/logs', { type: 'debut', km: 120500, reservoir: 80, checklist: { authorisations: true, cmr: true, ma: false, tryptique: true } }, D), 201);
  const ctl = ok(await post('driver/logs', { type: 'controle', moment: 'depart', note: 'RAS' }, D), 201);
  ok(await upload(`driver/logs/${ctl._id}/photos`, JPG, 'truck.jpg', D));
  const plein = ok(await post('driver/logs', { type: 'plein', km: 120900, litres: 300, montant: 3600 }, D), 201);
  assert.equal(ok(await get('driver/logs', D)).items.length, 3);
  assert.equal((await get('missions', D)).status, 403);
  assert.equal((await get('trucks', D)).status, 403);
  assert.equal((await get('driver-logs', D)).status, 403);
  const office = ok(await get('driver-logs'));
  assert.equal(office.items.length, 3);
  assert.equal(office.items.find((x) => x._id === ctl._id).photos.length, 1);
  const photo = await get(`driver-logs/${ctl._id}/photos/0`);
  assert.equal(photo.status, 200); assert.equal(photo.headers['content-type'], 'image/jpeg');
  ok(await post(`driver-logs/${plein._id}/valider`, {}, S));
  const ops = ok(await get(`operations?truck=${t1}`));
  assert.ok((ops.items || ops).some((o) => o.kind === 'plein' && o.meta?.litres === 300));
  assert.equal((await post(`driver-logs/${plein._id}/valider`, {}, S)).status, 409);
  assert.equal((await post('driver/logs', { type: 'plein', litres: -5 }, D)).status, 400);
});

// ---------------- Sécurité ----------------
test('security: nested query operators are not interpreted, security headers are set', async () => {
  const r = await get('missions?statut[$ne]=x');
  assert.equal(r.status, 200);
  assert.equal((await get('missions?statut=terminee&statut=annulee')).status, 400);
  assert.equal((await get('missions?from=2026-01-01&from=2026-02-01')).status, 400);
  const h = await request(app).get('/api/health');
  assert.match(h.headers['content-security-policy'] || '', /default-src 'self'/);
  assert.equal(h.headers['x-content-type-options'], 'nosniff');
  assert.equal((await get('dossiers/trajets', { Authorization: 'Bearer nope' })).status, 401);
});
