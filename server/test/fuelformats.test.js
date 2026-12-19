// Lecteurs de relevés fournisseurs (Nieves Excel, AS24 PDF) : pas de base de données requise.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { looseKey, as24PlateKey, pdfRows, parseAs24, nievesColumns, parseNieves } from '../src/biz/fuelFormats.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const pdfPath = path.join(root, 'as24 15-12.pdf');
const xlsxPath = path.join(root, 'invoice nieves es.xlsx');
const HEAD = ['Albarán', 'Código tarjeta', 'Código estación', 'Fecha', 'Producto', 'Litros', 'Precio', 'Dto. IVA', 'PVP', 'BI', 'Imp. IVA', 'Matrícula'];

test('plate keys ignore dashes, spaces and the MA- country prefix', () => {
  assert.equal(looseKey('48213-A-40'), '48213A40');
  assert.equal(looseKey('5028D40'), looseKey('5028-D-40'));
  assert.equal(as24PlateKey('MA- 11784D40'), '11784D40');
  assert.equal(as24PlateKey('4179 - D40'), '4179D40');
  assert.equal(as24PlateKey('MA123'), 'MA123');
});

test('Nieves header is recognised, other headers are not', () => {
  assert.deepEqual(nievesColumns(HEAD), { ref: 0, date: 3, product: 4, litres: 5, ht: 9, ttc: 10, plate: 11 });
  assert.equal(nievesColumns(['Date', 'Kenteken', 'Product', 'Liters', 'Bedrag']), null);
});

test('Nieves rows: date, litres, amounts excl. and incl. VAT; blank rows skipped', () => {
  const { rows } = parseNieves([HEAD, ['A1', 'c', 1, '2026-12-16T10:42:00.000Z', 'GASOIL A', 150.01, 1.384, 0, 1.384, 171.58, 207.61, '5028D40'], Array(12).fill('')], nievesColumns(HEAD));
  assert.equal(rows.length, 1);
  assert.deepEqual({ d: rows[0].date, h: rows[0].heure, l: rows[0].litres, ht: rows[0].ht, ttc: rows[0].ttc, p: rows[0].plate }, { d: '2026-12-16', h: '10:42', l: 150.01, ht: 171.58, ttc: 207.61, p: '5028D40' });
});

test('real AS24 PDF: every fuel and toll line is read and matches the printed totals', { skip: !fs.existsSync(pdfPath) }, async () => {
  const { rows, controle } = parseAs24(await pdfRows(fs.readFileSync(pdfPath)));
  assert.equal(rows.filter((r) => r.product === 'Péage').length, 21);
  assert.equal(rows.filter((r) => r.product !== 'Péage').length, 23);
  assert.equal(controle.carburant.lu, controle.carburant.attendu);
  assert.equal(controle.peage.lu, controle.peage.attendu);
  const diesel = rows.find((r) => r.product === 'Diesel' && r.date === '2026-12-07');
  assert.deepEqual({ plate: diesel.plate, litres: diesel.litres, ht: diesel.ht, ttc: diesel.ttc }, { plate: '5029D40', litres: 30.01, ht: 41.74, ttc: 50.51 });
  assert.ok(rows.filter((r) => r.product === 'Péage').every((r) => /^\d+[A-Z]\d+$/.test(as24PlateKey(r.plate))));
});

test('real Nieves sheet: 36 lines, all with a date, a plate and amounts', { skip: !fs.existsSync(xlsxPath) }, async () => {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(xlsxPath);
  const table = []; wb.worksheets[0].eachRow((r) => table.push(r.values.slice(1)));
  const { rows } = parseNieves(table, nievesColumns(table[0]));
  assert.equal(rows.length, 36);
  assert.ok(rows.every((r) => r.date && r.plate && r.ht > 0 && r.ttc > r.ht));
});
