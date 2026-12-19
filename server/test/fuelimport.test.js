// Import quotidien carburant / péage (Nieves Excel, AS24 PDF) : camion reconnu par la plaque, EUR → MAD, rattachement automatique au dossier.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { boot, close } from './helpers.js';

process.env.UPLOAD_DIR = path.join(os.tmpdir(), `sf-fuelimport-${Date.now()}`);
const H = (t) => ({ Authorization: `Bearer ${t}`, 'X-Confirm-Caisse': '1' });
const ok = (r, s = 200) => { assert.equal(r.status, s, JSON.stringify(r.body)); return r.body; };
let app, A, mission;
const post = (p, body) => request(app).post(`/api/${p}`).set(A).send(body);
const get = (p) => request(app).get(`/api/${p}`).set(A);
const upload = (p, buf, name) => request(app).post(`/api/${p}`).set(A).set('Content-Type', 'application/octet-stream').set('X-Filename', name).send(buf);

const HEAD = ['Albarán', 'Código tarjeta', 'Código estación', 'Fecha', 'Producto', 'Litros', 'Precio', 'Dto. IVA', 'PVP', 'BI', 'Imp. IVA', 'Matrícula'];
async function nievesFile() {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('NIEVES');
  ws.addRow(HEAD);
  ws.addRow(['N1', 'c1', 11004, '2026-12-16T10:42:00.000Z', 'GASOIL A', 150.01, 1.384, 0, 1.384, 171.58, 207.61, '5028D40']);
  ws.addRow(['N2', 'c1', 11004, '2026-12-16T10:50:00.000Z', 'ADBLUE ®', 20, 0.899, 0.15, 0.749, 12.38, 14.98, '5028D40']);
  ws.addRow(['N3', 'c9', 11004, '2026-12-16T11:00:00.000Z', 'GASOIL A', 100, 1.384, 0, 1.384, 114.38, 138.4, '9999D40']);
  ws.addRow(['N4', 'c1', 11004, '2026-12-01T11:00:00.000Z', 'GASOIL A', 100, 1.384, 0, 1.384, 114.38, 138.4, '5028D40']);
  ws.getRow(6).getCell(6).value = 'liters';
  return Buffer.from(await wb.xlsx.writeBuffer());
}

before(async () => {
  const b = await boot(); app = b.app; A = H(b.token);
  const truck = ok(await post('trucks', { immatriculation: '5028-D-40' }), 201)._id;
  ok(await post('trucks', { immatriculation: '5029-D-40' }), 201);
  const client = ok(await post('clients', { nom: 'Client Export' }), 201)._id;
  mission = ok(await post('missions', { client, dateMission: '2026-12-14', mode: 'km', prixKm: 10, tva: 20, statut: 'en_cours', truck,
    trajets: [{ truck, depart: 'Tanger', arrivee: 'Rotterdam', dateDepart: '2026-12-14', dateArrivee: '2026-12-17', kmCamion: 2300, kmClient: 2250 }] }), 201);
});
after(async () => { await close(); fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); });

test('Nieves preview: truck matched by plate, EUR converted to MAD, dossier shown, unknown plate and stray note reported', async () => {
  const p = ok(await upload('import-carburant/apercu', await nievesFile(), 'nieves.xlsx'));
  assert.equal(p.fournisseur, 'nieves');
  assert.equal(p.rows.length, 4);
  assert.equal(p.rows[0].montant, Math.round(171.58 * 10.8 * 100) / 100);
  assert.equal(p.rows[0].dossier, mission.ref);
  assert.deepEqual(p.inconnus, ['9999D40']);
  assert.equal(p.rows[3].dossier, '');
  const ttc = ok(await upload('import-carburant/apercu?base=ttc', await nievesFile(), 'nieves.xlsx'));
  assert.equal(ttc.rows[0].montant, Math.round(207.61 * 10.8 * 100) / 100);
});

test('Nieves import books diesel and AdBlue to the truck and its dossier, and a second import adds nothing', async () => {
  const v = ok(await upload('import-carburant/valider', await nievesFile(), 'nieves.xlsx'));
  assert.equal(v.crees, 3);
  assert.deepEqual(v.dossiers, { lies: 2, aucun: 1, ambigus: 0, factures: 0 });
  const d = ok(await get(`missions/${mission._id}`));
  const mad = (eur) => Math.round(eur * 10.8 * 100) / 100; // chaque ligne est arrondie au centime puis additionnée
  assert.equal(d.coutsLies, Math.round((mad(171.58) + mad(12.38)) * 100) / 100);
  assert.equal(ok(await upload('import-carburant/valider', await nievesFile(), 'nieves.xlsx')).crees, 0);
  assert.equal(ok(await get(`missions/${mission._id}`)).coutsLies, d.coutsLies);
  // le relevé devient un achat chez le fournisseur (Achats), réglable plus tard
  const achats = ok(await get('achats')).items;
  const achat = achats.find((x) => x.numero === v.achat.numero);
  assert.ok(achat, 'achat créé');
  assert.equal(achat.fournisseur.nom, 'Nieves');
  assert.equal(achat.totalTTC, Math.round((mad(171.58) + mad(12.38) + mad(114.38)) * 100) / 100);
  assert.equal(achat.lignes.length, 2);
  assert.equal(ok(await upload('import-carburant/valider', await nievesFile(), 'nieves.xlsx')).achat, null);
});

const pdfPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'as24 15-12.pdf');
test('AS24 PDF: fuel and tolls are read, totals check out, unknown plates reported', { skip: !fs.existsSync(pdfPath) }, async () => {
  const buf = fs.readFileSync(pdfPath);
  const p = ok(await upload('import-carburant/apercu', buf, 'as24.pdf'));
  assert.equal(p.fournisseur, 'as24');
  assert.equal(p.rows.length, 44);
  assert.equal(p.controle.carburant.lu, p.controle.carburant.attendu);
  assert.equal(p.controle.peage.lu, p.controle.peage.attendu);
  assert.ok(p.rows.filter((r) => r.categorie === 'peage').length === 21);
  assert.ok(p.inconnus.length > 0 && !p.inconnus.includes('5029D40'));
  const v = ok(await upload('import-carburant/valider', buf, 'as24.pdf'));
  assert.equal(v.crees, p.kpis.valides);
  assert.equal(ok(await upload('import-carburant/valider', buf, 'as24.pdf')).crees, 0);
});

test('unrecognised spreadsheet in auto mode is refused with a clear message', async () => {
  const csv = Buffer.from('Date;Kenteken;Product;Liters;Bedrag\n2026-12-16;5028-D-40;Diesel;10;120\n');
  const r = await upload('import-carburant/apercu?fournisseur=auto', csv, 'x.csv');
  assert.equal(r.status, 400);
  assert.match(r.body.error, /fournisseur/i);
  assert.equal((await upload('import-carburant/apercu?fournisseur=shell', csv, 'x.csv')).status, 200);
});

test('two simultaneous imports of the same file book each line once', async () => {
  const csv = Buffer.from('Date;Kenteken;Product;Liters;Bedrag\n2026-12-16;5029-D-40;Diesel;200;2400\n');
  const [x, y] = await Promise.all([upload('import-carburant/valider?fournisseur=shell', csv, 'race.csv'), upload('import-carburant/valider?fournisseur=shell', csv, 'race.csv')]);
  assert.equal(x.status, 200); assert.equal(y.status, 200);
  assert.equal(x.body.crees + y.body.crees, 1);
});
