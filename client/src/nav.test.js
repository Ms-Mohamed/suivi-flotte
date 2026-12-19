// Tests du menu (node --test client/src/nav.test.js) : titres de la feuille Excel « dashboard software », entrées compactes, aucune page perdue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENU, TAB_GROUPS, SUB_TAB_GROUPS, menuFor, findSoon, tabGroupFor, subTabGroupFor, tabActive, isItemActive, allLinks, soonPath } from './nav.js';

const appSource = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
const routePaths = new Set([...appSource.matchAll(/path="([^"]+)"/g)].map((m) => `/${m[1]}`));
['/rh/employes', '/rh/pointage', '/rh/avances', '/rh/primes', '/rh/paie', '/rh/contrats', '/rh/alertes', '/'].forEach((p) => routePaths.add(p));
// Routes générées par une boucle dans App.jsx (path={`couts-camions/${c}`}).
for (const m of appSource.matchAll(/\[([^\]]+)\]\.map\(\(c\) => <Route key=\{c\} path=\{`([^$]+)\$\{c\}`\}/g)) for (const c of m[1].match(/'([^']+)'/g)) routePaths.add(`/${m[2]}${c.slice(1, -1)}`);
const pathOf = (to) => to.split('?')[0];
const routeExists = (to) => routePaths.has(to) || to.startsWith('/bientot/');

test('top-level section titles follow the Excel sheet (fuel invoices removed, deplacement moved into the dossier)', () => {
  assert.deepEqual(MENU.map((s) => s.en), [
    'Dashboard', 'Dossier', 'trucks', 'Drivers', 'Office', 'results/analytic', 'Administration',
    'control cash', 'TMSA', 'Application drivers', 'HV Holland',
  ]);
});

test('the menu is compact: only 3 sections expand, and the whole menu has 17 clickable items', () => {
  assert.deepEqual(MENU.filter((s) => s.items).map((s) => s.id), ['dashboard', 'dossier', 'administration']);
  assert.ok(allLinks(MENU).length <= 17, `menu has ${allLinks(MENU).length} entries`);
  const labels = (id) => MENU.find((s) => s.id === id).items.map((i) => i.en);
  assert.deepEqual(labels('dashboard'), ['Overview', 'statistics']);
  assert.deepEqual(labels('dossier'), ['new dossier', 'history']);
  assert.deepEqual(labels('administration'), ['invoices', 'achat', 'clients', 'all costs', 'rh + paie']);
});

test('deplacement is part of the dossier, not a menu entry', () => {
  assert.equal(allLinks(MENU).some((l) => /deplacement/i.test(l.en)), false);
  assert.ok(TAB_GROUPS.history.some((t) => t.to === '/deplacements'));
  const dossierDetail = readFileSync(new URL('./pages/DossierDetail.jsx', import.meta.url), 'utf8');
  assert.match(dossierDetail, /TripsEditor/);
  const commercial = readFileSync(new URL('./pages/Commercial.jsx', import.meta.url), 'utf8');
  assert.match(commercial, /label: 'Parcours et déplacement'/);
});

test('every menu item has an English and a French label', () => {
  for (const s of MENU) {
    assert.ok(s.en && s.fr, `section ${s.id}`);
    for (const l of allLinks([s])) assert.ok(l.en && l.fr, `${s.id} › ${l.en}`);
  }
});

test('every link and tab points to an existing page', () => {
  for (const l of allLinks(MENU)) assert.ok(routeExists(pathOf(l.to)), `missing route for ${l.en}: ${l.to}`);
  for (const [key, tabs] of Object.entries({ ...TAB_GROUPS, ...SUB_TAB_GROUPS })) for (const t of tabs) for (const p of [t.to, ...(t.also || [])]) assert.ok(routeExists(p), `tab ${key}: ${p}`);
});

test('every menu entry opens a real page (nothing left "coming soon")', () => {
  assert.deepEqual(allLinks(MENU).filter((l) => l.soon || l.to.startsWith('/bientot/')).map((l) => l.en), []);
  assert.equal(findSoon('tmsa'), null);
  assert.equal(soonPath('x'), '/bientot/x');
  const to = (en) => allLinks(MENU).find((l) => l.en === en).to;
  assert.equal(to('TMSA'), '/tmsa');
  assert.equal(to('HV Holland'), '/hv-holland');
  assert.equal(to('Application drivers'), '/application-chauffeurs');
  assert.equal(to('new dossier'), '/missions');
});

test('pages moved behind a menu entry stay reachable as tabs, with a second bar for details', () => {
  assert.deepEqual(tabGroupFor('/rentabilite', 'saisie').map((t) => t.to).slice(0, 2), ['/dossier/turnover', '/dossier/km']);
  assert.deepEqual(tabGroupFor('/depenses', 'saisie').map((t) => t.to), ['/tous-les-couts', '/depenses']);
  assert.deepEqual(tabGroupFor('/releve-bancaire', 'saisie').map((t) => t.to), ['/caisse', '/releve-bancaire']);
  assert.deepEqual(tabGroupFor('/devis', 'saisie').map((t) => t.to), ['/clients', '/devis', '/bons-livraison']);
  assert.ok(subTabGroupFor('/couts-camions/pneus', 'saisie').some((t) => t.to === '/factures-carburant'));
  assert.ok(tabGroupFor('/gasoil', 'saisie').some((t) => tabActive(t, '/gasoil') && t.to === '/couts-camions'));
  assert.equal(subTabGroupFor('/camions', 'saisie'), null);
  assert.ok(subTabGroupFor('/dossier/deplacement', 'saisie').some((t) => t.to === '/deplacements'));
  const cash = MENU.find((s) => s.id === 'cash');
  assert.equal(isItemActive(cash, '/releve-bancaire'), true);
  const trucks = MENU.find((s) => s.id === 'trucks');
  for (const p of ['/couts-camions', '/couts-camions/pneus', '/maintenance', '/gasoil', '/factures-carburant', '/documents', '/alertes-vehicules', '/camion/abc']) assert.equal(isItemActive(trucks, p), true, p);
});

test('no page that existed before is lost: each old page is in the menu, a tab, or the gear menu', () => {
  const reachable = new Set([...allLinks(MENU).map((l) => pathOf(l.to)), ...Object.values({ ...TAB_GROUPS, ...SUB_TAB_GROUPS }).flat().flatMap((t) => [t.to, ...(t.also || [])]), '/utilisateurs', '/parametres', '/import']);
  const old = ['/camions', '/missions', '/locations', '/calendrier', '/disponibilite', '/operations', '/semaines', '/rapport-heures',
    '/clients', '/devis', '/bons-livraison', '/factures', '/avoirs', '/paiements', '/releve-reglements', '/releve-missions', '/caisse', '/depenses', '/rentabilite',
    '/st/operations', '/st/sous-traitants', '/st/vehicules', '/st/tonnage', '/st/paiements',
    '/achats/fournisseurs', '/achats/articles', '/achats', '/achats/paiements', '/achats/releve',
    '/rh/employes', '/rh/pointage', '/rh/avances', '/rh/primes', '/rh/paie', '/rh/contrats', '/rh/alertes',
    '/gasoil', '/maintenance', '/documents', '/alertes-vehicules', '/pannes', '/pieces', '/mouvements-pieces', '/rapports', '/rapport',
    '/allarms', '/dossier/frais', '/dossier/km', '/dossier/turnover', '/dossier/historique', '/dossier/combiner', '/dossier/deplacement', '/dossier/gasoil', '/dossier/documents',
    '/couts-camions', '/couts-camions/pneus', '/couts-camions/adblue', '/couts-camions/peage', '/couts-camions/insurance', '/couts-camions/lease', '/couts-camions/deprication',
    '/tous-les-couts', '/tous-les-couts/office', '/tous-les-couts/trucks', '/tous-les-couts/shipments', '/tous-les-couts/deplacement', '/tous-les-couts/salary',
    '/chauffeurs/liste', '/chauffeurs/documents', '/chauffeurs/alarmes', '/bureau/documents', '/deplacements', '/factures-carburant'];
  for (const p of old) assert.ok(reachable.has(p), `old page no longer reachable: ${p}`);
});

test('admin-only entries are hidden from other roles', () => {
  const has = (role, en) => allLinks(menuFor(role)).some((l) => l.en === en);
  assert.equal(has('admin', 'rh + paie'), true);
  assert.equal(has('saisie', 'rh + paie'), false);
  assert.equal(TAB_GROUPS.rh.every((t) => t.roles?.includes('admin')), true);
  assert.equal(menuFor('admin').find((s) => s.id === 'drivers').to, '/chauffeurs/liste');
  assert.equal(menuFor('saisie').find((s) => s.id === 'drivers').to, '/chauffeurs/documents');
  assert.deepEqual(tabGroupFor('/chauffeurs/documents', 'saisie').map((t) => t.to), ['/chauffeurs/documents', '/chauffeurs/alarmes']);
});

test('a tab page highlights the menu item it belongs to', () => {
  const dossier = MENU.find((s) => s.id === 'dossier').items[0];
  assert.equal(isItemActive(dossier, '/missions'), true);
  assert.equal(isItemActive(dossier, '/locations'), true);
  assert.equal(isItemActive(dossier, '/st/tonnage'), true);
  assert.equal(isItemActive(dossier, '/dossier/turnover'), false);
  const history = MENU.find((s) => s.id === 'dossier').items[1];
  for (const p of ['/dossier/turnover', '/dossier/km', '/deplacements', '/dossier/deplacement', '/rentabilite', '/dossier/historique']) assert.equal(isItemActive(history, p), true, p);
  const overview = MENU[0].items[0];
  assert.equal(isItemActive(overview, '/'), true);
  assert.equal(isItemActive(overview, '/allarms'), true);
  assert.equal(isItemActive(overview, '/camions'), false);
  const achat = MENU.find((s) => s.id === 'administration').items[1];
  assert.equal(isItemActive(achat, '/achats/releve'), true);
  const costs = MENU.find((s) => s.id === 'administration').items[3];
  assert.equal(isItemActive(costs, '/tous-les-couts/salary'), true);
});

test('tabGroupFor returns the tab bar for a page, filtered by role', () => {
  assert.equal(tabGroupFor('/avoirs', 'admin')[0].to, '/factures');
  assert.equal(tabGroupFor('/rh/paie', 'saisie'), null);
  assert.equal(tabGroupFor('/tmsa', 'admin'), null);
});
