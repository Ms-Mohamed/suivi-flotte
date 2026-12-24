import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeLog, filterLogs, countByCat, photoLabel } from './driverDescribe.js';

const base = { _id: 'a', photos: [], data: {}, valide: false, checklist: {} };
const rowMap = (m) => Object.fromEntries(m.rows);

test('fuel fill-up: category, quantity, price per litre and booking link', () => {
  const m = describeLog({ ...base, type: 'plein', produit: 'diesel', litres: 300, km: 120250, montant: 3000, data: { lieu: 'Maroc' }, operation: 'op1' });
  assert.equal(m.cat, 'fuel'); assert.equal(m.needsValidation, true);
  assert.deepEqual(m.links, [{ kind: 'operation', id: 'op1' }]);
  assert.ok(Object.values(rowMap(m)).some((v) => v.includes('10')), 'price per litre = 10 MAD');
});

test('expense in euros shows the original amount and the dossier booking', () => {
  const m = describeLog({ ...base, type: 'evenement', action: 'frais', montant: 20, data: { genre: 'Parking', sens: 'Export', devise: 'eur', montantMad: 216, imputeDossier: true } });
  assert.equal(m.cat, 'cost');
  assert.ok(Object.values(rowMap(m)).some((v) => v.includes('€')));
  assert.ok(Object.values(rowMap(m)).some((v) => v.includes('216')));
  assert.equal(m.needsValidation, true);
});

test('emergency: immobilised flag and breakdown link', () => {
  const m = describeLog({ ...base, type: 'evenement', action: 'sos', note: 'Moteur', data: { genre: 'Panne', roule: false, panneId: 'p1' } });
  assert.equal(m.cat, 'sos'); assert.deepEqual(m.links, [{ kind: 'panne', id: 'p1' }]);
  assert.ok(Object.values(rowMap(m)).some((v) => /immobilis/i.test(v)));
});

test('truck check lists every paper as present or missing', () => {
  const m = describeLog({ ...base, type: 'controle', checklist: { authorisations: true, cmr: true, ma: false, tryptique: true } });
  assert.equal(m.yesNo.length, 4); assert.equal(m.yesNo.find((x) => x.label === 'MA').ok, false);
});

test('handover, weighing and delivery are readable, not raw key: value', () => {
  const h = describeLog({ ...base, type: 'evenement', action: 'passation', km: 99000, data: { sens: 'Je donne', lieu: 'Tanger Med', scelle: '0458213', etat: 'Problème', probleme: 'Scellé abîmé' } });
  assert.equal(h.cat, 'trip'); const r = rowMap(h);
  assert.ok(Object.values(r).includes('0458213')); assert.ok(Object.values(r).includes('Scellé abîmé'));
  assert.ok(describeLog({ ...base, type: 'evenement', action: 'poids', data: { sens: 'Export', kg: 24000 } }).rows.some(([, v]) => /24.000 kg/.test(v.replace(/\s/g, '.')) || v.includes('kg')));
  assert.ok(describeLog({ ...base, type: 'evenement', action: 'client_dep', data: { recepteur: 'M. Alami', reserves: 'Aucune' } }).rows.some(([, v]) => v === 'M. Alami'));
});

test('every action the phone app can send gets a title (none falls back to the raw code)', () => {
  const actions = ['bateau', 'port', 'client_arr', 'client_dep', 'client_charge', 'douane_arr', 'douane_dep', 'poids', 'reservoir', 'passation', 'remorque', 'camion'];
  for (const a of actions) assert.notEqual(describeLog({ ...base, type: 'evenement', action: a }).title, a, a);
});

test('filters: by category, pending only, photos only, text search; counts per category', () => {
  const logs = [
    { ...base, _id: '1', type: 'plein', litres: 100, photos: [{}] },
    { ...base, _id: '2', type: 'evenement', action: 'frais', montant: 5, data: { genre: 'Parking' }, valide: true },
    { ...base, _id: '3', type: 'evenement', action: 'message', note: 'Je suis en retard', data: { texte: 'Je suis en retard' } },
  ];
  assert.deepEqual(countByCat(logs), { fuel: 1, cost: 1, message: 1 });
  assert.deepEqual(filterLogs(logs, { cats: new Set(['cost']) }).map((l) => l._id), ['2']);
  assert.deepEqual(filterLogs(logs, { onlyPhotos: true }).map((l) => l._id), ['1']);
  assert.deepEqual(filterLogs(logs, { onlyPending: true }).map((l) => l._id), ['1', '3']);
  assert.deepEqual(filterLogs(logs, { query: 'retard' }).map((l) => l._id), ['3']);
});

test('each photo carries its name; a refused photo does not shift the next ones', () => {
  const l = { ...base, type: 'debut', data: { photos: ['Camion', 'Remorque', 'Problème'] }, photos: [{ nom: 'c-abc-x1-1.jpg' }, { nom: 'c-abc-x1-3.jpg' }] };
  assert.match(photoLabel(l, 0), /Truck|Camion/);
  assert.match(photoLabel(l, 1), /Problem/, 'photo 2 was refused: the second stored photo is the third one taken');
  assert.equal(photoLabel({ ...base, photos: [{ nom: 'old.jpg' }] }, 0), '', 'entries sent by older phones have no names');
});

test('the office sees which photos the driver skipped', () => {
  const m = describeLog({ ...base, type: 'evenement', action: 'port', data: { sens: 'Export', port: 'Tanger Med', photos: ['CMR'], manquantes: ['Plomb / scellé'] } });
  assert.ok(m.rows.some(([k, v]) => /Missing|manquantes/.test(k) && /Seal|scellé/.test(v)));
});

test('a déplacement is readable, shows its price and waits for validation; a free one or an arrival does not', () => {
  const data = { etape: 'depart', but: 'Je rentre chez moi', de: 'Madrid', vers: 'Tanger', moyen: 'Bus / train', devise: 'eur', ts: 1, dossier: 'D-1' };
  const m = describeLog({ ...base, type: 'evenement', action: 'deplacement', montant: 45, data });
  assert.equal(m.cat, 'cost'); assert.equal(m.needsValidation, true); assert.match(m.title, /placement|Travel/);
  const v = Object.values(rowMap(m)).join(' | '); assert.match(v, /Madrid → Tanger/); assert.match(v, /45.*€/); assert.match(v, /Bus/); assert.match(v, /D-1/);
  assert.equal(describeLog({ ...base, type: 'evenement', action: 'deplacement', montant: 0, data }).needsValidation, false);
  const a = describeLog({ ...base, type: 'evenement', action: 'deplacement', montant: 0, data: { ...data, etape: 'arrivee', minutes: 95 } });
  assert.equal(a.needsValidation, false); assert.match(Object.values(rowMap(a)).join(' | '), /1 h 35/);
});
