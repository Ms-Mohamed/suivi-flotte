// Menu de l'application : les titres de section sont ceux de la feuille Excel « dashboard software » du client ; le contenu de la feuille
// est regroupé en peu d'entrées (une page par entrée, le reste en onglets — voir TAB_GROUPS). Libellés anglais (défaut) et français.
// Le mécanisme « bientôt disponible » (/bientot/<clé>) reste pour de futurs ajouts.

export const soonPath = (key) => `/bientot/${key}`;

/** Élément « bientôt disponible » : phase du plan + lignes de la feuille Excel à réaliser. */
export const soon = (key, en, fr, phase, notes = [], extra = {}) => ({ soon: key, to: soonPath(key), en, fr, phase, notes, ...extra });
const link = (to, en, fr, extra = {}) => ({ to, en, fr, ...extra });
const ADMIN = ['admin'];

export const MENU = [
  { id: 'dashboard', en: 'Dashboard', fr: 'Tableau de bord', items: [
    link('/', 'Overview', "Vue d'ensemble", { icon: 'LayoutDashboard', end: true, tabs: 'overview' }),
    link('/rapport', 'statistics', 'statistiques', { icon: 'ChartColumn', tabs: 'stats' }),
  ] },
  { id: 'dossier', en: 'Dossier', fr: 'Dossier', items: [
    link('/missions', 'new dossier', 'nouveau dossier', { icon: 'FilePlus', tabs: 'dossier' }),
    link('/dossier/turnover', 'history', 'historique', { icon: 'History', tabs: ['history', 'deplacement'] }),
  ] },
  { id: 'trucks', en: 'trucks', fr: 'camions', to: '/camions', icon: 'Truck', tabs: ['trucks', 'truckcosts'], also: ['/camion/'] },
  { id: 'drivers', en: 'Drivers', fr: 'Chauffeurs', to: '/chauffeurs/documents', icon: 'Users', tabs: 'drivers', landing: { admin: '/chauffeurs/liste' } },
  { id: 'office', en: 'Office', fr: 'Bureau', to: '/bureau/documents', icon: 'Briefcase' },
  { id: 'results', en: 'results/analytic', fr: 'résultats/analyse', to: '/operations', icon: 'ClipboardList', tabs: 'results' },
  { id: 'administration', en: 'Administration', fr: 'Administration', items: [
    link('/factures', 'invoices', 'factures', { icon: 'Receipt', tabs: 'invoices' }),
    link('/achats', 'achat', 'achats', { icon: 'ShoppingCart', tabs: 'achat', end: true }),
    link('/clients', 'clients', 'clients', { icon: 'Contact', tabs: 'clients' }),
    link('/tous-les-couts', 'all costs', 'tous les coûts', { icon: 'Coins', tabs: ['costs', 'globalcosts'] }),
    link('/rh/employes', 'rh + paie', 'RH + paie', { icon: 'Users', tabs: 'rh', roles: ADMIN }),
  ] },
  { id: 'cash', en: 'control cash', fr: 'contrôle caisse', to: '/caisse', icon: 'Banknote', tabs: 'cash' },
  { id: 'tmsa', en: 'TMSA', fr: 'TMSA', to: '/tmsa', icon: 'ShieldCheck' },
  { id: 'driver-app', en: 'Application drivers', fr: 'Application chauffeurs', to: '/application-chauffeurs', icon: 'Smartphone' },
];

// Barres d'onglets : toutes les pages de la feuille Excel restent accessibles, rangées sous l'élément du menu qui les regroupe.
// Libellés en français : la traduction anglaise est faite par le module i18n. `also` : chemins qui activent l'onglet.
export const TAB_GROUPS = {
  overview: [{ to: '/', label: "Vue d'ensemble" }, { to: '/allarms', label: 'Alarmes' }],
  stats: [{ to: '/rapport', label: 'Rapport global' }, { to: '/rapports', label: 'Rapport annuel' }],
  dossier: [
    { to: '/missions', label: 'Dossiers' }, { to: '/locations', label: 'Locations' },
    { to: '/st/operations', label: 'Opérations sous-traitées' }, { to: '/st/sous-traitants', label: 'Sous-traitants' },
    { to: '/st/vehicules', label: 'Véhicules sous-traitants' }, { to: '/st/tonnage', label: 'Rapport tonnage' }, { to: '/st/paiements', label: 'Paiements sous-traitants' },
  ],
  history: [
    { to: '/dossier/turnover', label: "Chiffre d'affaires" }, { to: '/dossier/km', label: 'km camion / km client' },
    { to: '/deplacements', label: 'Déplacement', also: ['/dossier/deplacement'] }, { to: '/dossier/frais', label: 'Frais par expédition' },
    { to: '/dossier/documents', label: 'Documents' }, { to: '/dossier/combiner', label: 'Regrouper en facture' }, { to: '/dossier/gasoil', label: 'Gasoil de la période' },
    { to: '/rentabilite', label: 'Rentabilité' }, { to: '/dossier/historique', label: 'Journal des modifications' },
  ],
  trucks: [
    { to: '/camions', label: 'Camions' },
    { to: '/couts-camions', label: 'Coûts', also: ['/maintenance', '/gasoil', '/factures-carburant', '/couts-camions/pneus', '/couts-camions/adblue', '/couts-camions/peage', '/couts-camions/insurance', '/couts-camions/lease', '/couts-camions/deprication'] },
    { to: '/documents', label: 'Documents' }, { to: '/alertes-vehicules', label: 'Alarmes' },
    { to: '/calendrier', label: 'Calendrier' }, { to: '/disponibilite', label: 'Disponibilité' },
    { to: '/rapport-heures', label: 'Rapport des heures' }, { to: '/pannes', label: 'Pannes' }, { to: '/pieces', label: 'Pièces & stock' }, { to: '/mouvements-pieces', label: 'Mouvements de stock' },
  ],
  drivers: [
    { to: '/chauffeurs/liste', label: 'Liste des chauffeurs', roles: ADMIN }, { to: '/chauffeurs/documents', label: 'Documents' }, { to: '/chauffeurs/alarmes', label: 'Alarmes' },
  ],
  results: [{ to: '/operations', label: 'Opérations' }, { to: '/semaines', label: 'Par semaine/mois' }],
  invoices: [
    { to: '/factures', label: 'Factures' }, { to: '/avoirs', label: 'Avoirs' }, { to: '/paiements', label: 'Paiements clients' },
    { to: '/releve-reglements', label: 'Relevé règlements' }, { to: '/releve-missions', label: 'Relevé missions client' },
  ],
  achat: [
    { to: '/achats', label: 'Achats' }, { to: '/achats/fournisseurs', label: 'Fournisseurs' }, { to: '/achats/articles', label: 'Articles & services' },
    { to: '/achats/paiements', label: 'Suivi paiements' }, { to: '/achats/releve', label: 'Relevé achats' },
  ],
  clients: [{ to: '/clients', label: 'Clients' }, { to: '/devis', label: 'Devis' }, { to: '/bons-livraison', label: 'Bons de livraison' }],
  costs: [{ to: '/tous-les-couts', label: 'Synthèse des coûts', also: ['/tous-les-couts/lignes', '/tous-les-couts/maintenance', '/tous-les-couts/pneus', '/tous-les-couts/carburant', '/tous-les-couts/peage', '/tous-les-couts/trucks', '/tous-les-couts/deplacement', '/tous-les-couts/salary', '/tous-les-couts/shipments', '/tous-les-couts/achats', '/tous-les-couts/office'] }, { to: '/depenses', label: 'Dépenses' }],
  cash: [{ to: '/caisse', label: 'Caisse' }, { to: '/releve-bancaire', label: 'Relevé bancaire' }],
  rh: [
    { to: '/rh/employes', label: 'Employés' }, { to: '/rh/pointage', label: 'Pointage' }, { to: '/rh/avances', label: 'Avances' }, { to: '/rh/primes', label: 'Primes & retenues' },
    { to: '/rh/paie', label: 'Paie' }, { to: '/rh/contrats', label: 'Contrats' }, { to: '/rh/alertes', label: 'Alertes RH' },
  ].map((t) => ({ ...t, roles: ADMIN })),
};

// Deuxième barre d'onglets (sous la première) : détail d'un onglet — catégories de coûts, vues du déplacement.
export const SUB_TAB_GROUPS = {
  truckcosts: [
    { to: '/couts-camions', label: 'Tous les coûts' }, { to: '/maintenance', label: 'Entretien' }, { to: '/couts-camions/pneus', label: 'Pneus' }, { to: '/gasoil', label: 'Gasoil' },
    { to: '/factures-carburant', label: 'Factures carburant (import)' }, { to: '/couts-camions/adblue', label: 'AdBlue' }, { to: '/couts-camions/peage', label: 'Péage' },
    { to: '/couts-camions/insurance', label: 'Assurance' }, { to: '/couts-camions/lease', label: 'Leasing' }, { to: '/couts-camions/deprication', label: 'Amortissement' },
  ],
  globalcosts: [
    { to: '/tous-les-couts', label: 'Tous les coûts' },
    { to: '/tous-les-couts/lignes', label: 'Toutes les lignes' },
    { to: '/tous-les-couts/maintenance', label: 'Entretien' },
    { to: '/tous-les-couts/pneus', label: 'Pneus' },
    { to: '/tous-les-couts/carburant', label: 'Gasoil' },
    { to: '/tous-les-couts/peage', label: 'Péage' },
    { to: '/tous-les-couts/trucks', label: 'Autres coûts camions' },
    { to: '/tous-les-couts/deplacement', label: 'Dépenses chauffeurs' },
    { to: '/tous-les-couts/salary', label: 'Salaires' },
    { to: '/tous-les-couts/shipments', label: 'Expéditions' },
    { to: '/tous-les-couts/achats', label: 'Achats' },
    { to: '/tous-les-couts/office', label: 'Bureau' },
  ],
  deplacement: [{ to: '/deplacements', label: 'Vue par chauffeur / dossier' }, { to: '/dossier/deplacement', label: 'Trajets, avances et dépenses' }],
};

const groupOf = (key) => TAB_GROUPS[key] || SUB_TAB_GROUPS[key];
const tabActive = (t, path) => t.to === path || (t.also || []).includes(path);

const allowed = (x, role) => !x.roles || x.roles.includes(role);

/** Menu visible pour un rôle (éléments réservés retirés, sections vides retirées, lien d'arrivée propre au rôle). */
export function menuFor(role) {
  return MENU.filter((s) => allowed(s, role)).map((s) => {
    if (!s.items) return s.landing?.[role] ? { ...s, to: s.landing[role] } : s;
    const items = s.items.filter((i) => allowed(i, role));
    return { ...s, items };
  }).filter((s) => !s.items || s.items.length);
}

/** Tous les liens (sections à lien unique et éléments). */
export function allLinks(sections) {
  return sections.flatMap((s) => (s.items ? s.items : [s]));
}

export function findSoon(key) {
  return allLinks(MENU).find((l) => l.soon === key) || null;
}

const pathOf = (to) => to.split('?')[0];
const pathMatches = (to, path, end) => (end ? path === pathOf(to) : path === pathOf(to) || path.startsWith(`${pathOf(to)}/`));
const tabKeys = (item) => [].concat(item.tabs || []);

/** Un élément est actif sur sa page, sur les onglets de sa page et sur ses préfixes supplémentaires (ex. /camion/:id). */
export function isItemActive(item, path) {
  if (pathMatches(item.match || item.to, path, item.end)) return true;
  if (tabKeys(item).some((k) => groupOf(k).some((t) => tabActive(t, path)))) return true;
  return (item.also || []).some((p) => path.startsWith(p));
}

const visibleTabs = (group, role) => group.filter((t) => allowed(t, role));

/** Barre d'onglets principale de la page courante (filtrée par rôle), ou null. */
export function tabGroupFor(path, role) {
  const group = Object.values(TAB_GROUPS).find((tabs) => tabs.some((t) => tabActive(t, path)));
  if (!group) return null;
  const visible = visibleTabs(group, role);
  return visible.some((t) => tabActive(t, path)) ? visible : null;
}

/** Deuxième barre d'onglets (catégories de coûts, vues du déplacement), ou null. */
export function subTabGroupFor(path, role) {
  const group = Object.values(SUB_TAB_GROUPS).find((tabs) => tabs.some((t) => t.to === path));
  return group ? visibleTabs(group, role) : null;
}

export { tabActive };
