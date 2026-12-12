// Tests du menu (node --test client/src/nav.test.js) : le menu doit reprendre la feuille Excel « dashboard software ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENU, TAB_GROUPS, menuFor, findSoon, tabGroupFor, isItemActive, allLinks, soonPath } from './nav.js';

const appSource = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
const routePaths = new Set([...appSource.matchAll(/path="([^"]+)"/g)].map((m) => `/${m[1]}`));
['/rh/employes', '/rh/pointage', '/rh/avances', '/rh/primes', '/rh/paie', '/rh/contrats', '/rh/alertes', '/'].forEach((p) => routePaths.add(p));
// Routes générées par une boucle dans App.jsx (path={`couts-camions/${c}`}).
for (const m of appSource.matchAll(/\[([^\]]+)\]\.map\(\(c\) => <Route key=\{c\} path=\{`([^$]+)\$\{c\}`\}/g)) for (const c of m[1].match(/'([^']+)'/g)) routePaths.add(`/${m[2]}${c.slice(1, -1)}`);
const routeExists = (to) => routePaths.has(to) || to.startsWith('/bientot/');

test('top-level sections follow the Excel sheet, in order and word for word', () => {
  assert.deepEqual(MENU.map((s) => s.en), [
    'Dashboard', 'Dossier', 'trucks', 'Drivers', 'Office', 'results/analytic', 'Administration',
    'deplacement', 'control cash', 'TMSA', 'invoices nieves/shell/as24', 'Application drivers', 'HV Holland',
  ]);
});

test('sub-items keep the sheet wording (only "samaine" is corrected)', () => {
  const labels = (id) => MENU.find((s) => s.id === id).items.map((i) => i.en);
  assert.deepEqual(labels('dashboard'), ['Overview', 'statistics', 'allarms']);
  assert.deepEqual(labels('dossier'), [
    'new dossier', 'add costs per shipment (parking,telephone,others)', 'km camion / km client',
    'turnover per dossier/week/month/truck/client', 'history', 'make invoice from dossier',
    'combination 2 dossier -> 1 invoice', 'deplacement', 'combination periode of diesel action to dossier',
    'Add documents like tryptic/cmr/packing list/invoices/BL/BAD',
  ]);
  assert.deepEqual(labels('trucks'), ['all costs', 'documents', 'history costs', 'allarms like visite techn']);
  assert.deepEqual(MENU.find((s) => s.id === 'trucks').items[0].children.map((c) => c.en),
    ['maintenance', 'pneus', 'diesel', 'adblue', 'peage', 'insurance', 'lease', 'deprication']);
  assert.deepEqual(labels('results'), ['operations', 'per semaine/month']);
  assert.deepEqual(labels('administration'), ['invoices', 'achat', 'all costs', 'clients', 'devis', 'bon livrasion', 'rh + paie']);
  assert.deepEqual(MENU.find((s) => s.id === 'administration').items[2].children.map((c) => c.en),
    ['office', 'trucks', 'shipments', 'deplacement', 'salary']);
});

test('every menu item has an English and a French label', () => {
  for (const s of MENU) {
    assert.ok(s.en && s.fr, `section ${s.id}`);
    for (const l of allLinks([s])) assert.ok(l.en && l.fr, `${s.id} › ${l.en}`);
  }
});

test('every link and tab points to an existing page or a "coming soon" page', () => {
  for (const l of allLinks(MENU)) assert.ok(routeExists(l.to), `missing route for ${l.en}: ${l.to}`);
  for (const [key, tabs] of Object.entries(TAB_GROUPS)) for (const t of tabs) assert.ok(routeExists(t.to), `tab ${key}: ${t.to}`);
});

test('every item of the sheet now opens a real page (nothing left "coming soon")', () => {
  assert.deepEqual(allLinks(MENU).filter((l) => l.soon || l.to.startsWith('/bientot/')).map((l) => l.en), []);
  assert.equal(findSoon('tmsa'), null);
  assert.equal(soonPath('x'), '/bientot/x');
  const to = (en) => allLinks(MENU).find((l) => l.en === en).to;
  assert.equal(to('TMSA'), '/tmsa');
  assert.equal(to('HV Holland'), '/hv-holland');
  assert.equal(to('Application drivers'), '/application-chauffeurs');
  assert.equal(to('invoices nieves/shell/as24'), '/factures-carburant');
});

test('pages moved behind a new menu item stay reachable as tabs', () => {
  assert.deepEqual(tabGroupFor('/rentabilite', 'saisie').map((t) => t.to), ['/dossier/turnover', '/rentabilite']);
  assert.deepEqual(tabGroupFor('/depenses', 'saisie').map((t) => t.to), ['/tous-les-couts', '/depenses']);
  assert.deepEqual(tabGroupFor('/releve-bancaire', 'saisie').map((t) => t.to), ['/caisse', '/releve-bancaire']);
  const cash = MENU.find((s) => s.id === 'cash');
  assert.equal(isItemActive(cash, '/releve-bancaire'), true);
  const truckCosts = MENU.find((s) => s.id === 'trucks').items[0];
  assert.equal(isItemActive(truckCosts, '/couts-camions'), true);
  assert.equal(isItemActive(truckCosts, '/couts-camions/pneus'), false);
});

test('no page that existed before is lost: each old page is in the menu, a tab, or the gear menu', () => {
  const reachable = new Set([...allLinks(MENU).map((l) => l.to), ...Object.values(TAB_GROUPS).flat().map((t) => t.to), '/utilisateurs', '/parametres', '/import']);
  const old = ['/camions', '/missions', '/locations', '/calendrier', '/disponibilite', '/operations', '/semaines', '/rapport-heures',
    '/clients', '/devis', '/bons-livraison', '/factures', '/avoirs', '/paiements', '/releve-reglements', '/releve-missions', '/caisse', '/depenses', '/rentabilite',
    '/st/operations', '/st/sous-traitants', '/st/vehicules', '/st/tonnage', '/st/paiements',
    '/achats/fournisseurs', '/achats/articles', '/achats', '/achats/paiements', '/achats/releve',
    '/rh/employes', '/rh/pointage', '/rh/avances', '/rh/primes', '/rh/paie', '/rh/contrats', '/rh/alertes',
    '/gasoil', '/maintenance', '/documents', '/alertes-vehicules', '/pannes', '/pieces', '/mouvements-pieces', '/rapports', '/rapport'];
  for (const p of old) assert.ok(reachable.has(p), `old page no longer reachable: ${p}`);
});

test('admin-only entries are hidden from other roles', () => {
  const has = (role, en) => allLinks(menuFor(role)).some((l) => l.en === en);
  assert.equal(has('admin', 'rh + paie'), true);
  assert.equal(has('saisie', 'rh + paie'), false);
  assert.equal(TAB_GROUPS.rh.every((t) => t.roles?.includes('admin')), true);
});

test('a tab page highlights the menu item it belongs to', () => {
  const dossier = MENU.find((s) => s.id === 'dossier').items[0];
  assert.equal(isItemActive(dossier, '/locations'), true);
  assert.equal(isItemActive(dossier, '/st/tonnage'), true);
  const history = MENU.find((s) => s.id === 'trucks').items[2];
  assert.equal(isItemActive(history, '/camion/abc123'), true);
  assert.equal(isItemActive(history, '/pannes'), true);
  const overview = MENU[0].items[0];
  assert.equal(isItemActive(overview, '/'), true);
  assert.equal(isItemActive(overview, '/camions'), false);
  const achat = MENU.find((s) => s.id === 'administration').items[1];
  assert.equal(isItemActive(achat, '/achats/releve'), true);
});

test('tabGroupFor returns the tab bar for a page, filtered by role', () => {
  assert.equal(tabGroupFor('/avoirs', 'admin')[0].to, '/factures');
  assert.equal(tabGroupFor('/rh/paie', 'saisie'), null);
  assert.equal(tabGroupFor('/clients', 'admin'), null);
});
