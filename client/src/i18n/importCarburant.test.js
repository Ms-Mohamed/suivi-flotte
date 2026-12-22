// L'écran d'import carburant est marqué translate="no" : ses messages serveur passent par tr() et doivent tous avoir une entrée EN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const lire = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const entrees = new Set(['./words.txt', './patterns.txt', './server.txt'].flatMap((f) => lire(f).split(/\r?\n/)).map((l) => l.split(' => ')[0]));

test('every fuel import error sent by the server has an English translation', () => {
  const src = lire('../../../server/src/biz/couts.js');
  const erreurs = [...src.matchAll(/httpError\(400, '([^']+)'\)/g)].map((m) => m[1]);
  const lignes = ['Camion {} inconnu', 'Date illisible', 'Montant manquant', 'Déjà importée', 'Plein déjà déclaré par le chauffeur : complété avec le montant de la facture'];
  assert.ok(erreurs.length > 5);
  assert.deepEqual([...erreurs, ...lignes].filter((m) => !entrees.has(m)), []);
});

test('the fuel import screen translates the messages it receives', () => {
  const page = lire('../pages/Couts.jsx');
  for (const appel of ['tr(r.erreur)', 'tr(r.info)', 'tr(error)']) assert.ok(page.includes(appel), appel);
});
