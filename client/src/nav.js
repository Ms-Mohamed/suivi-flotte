// Menu de l'application : reprend mot pour mot la feuille Excel « dashboard software » du client.
// Libellés en anglais (langue par défaut) et en français (bouton « Français »). Seule correction : « samaine » → « semaine ».
// Tous les éléments de la feuille sont développés ; le mécanisme « bientôt disponible » (/bientot/<clé>) reste pour de futurs ajouts.

export const soonPath = (key) => `/bientot/${key}`;

/** Élément « bientôt disponible » : phase du plan + lignes de la feuille Excel à réaliser. */
export const soon = (key, en, fr, phase, notes = [], extra = {}) => ({ soon: key, to: soonPath(key), en, fr, phase, notes, ...extra });
const link = (to, en, fr, extra = {}) => ({ to, en, fr, ...extra });
const ADMIN = ['admin'];

export const MENU = [
  { id: 'dashboard', en: 'Dashboard', fr: 'Tableau de bord', items: [
    link('/', 'Overview', "Vue d'ensemble", { icon: 'LayoutDashboard', end: true }),
    link('/rapport', 'statistics', 'statistiques', { icon: 'ChartColumn', tabs: 'stats' }),
    link('/allarms', 'allarms', 'alarmes', { icon: 'Siren' }),
  ] },
  { id: 'dossier', en: 'Dossier', fr: 'Dossier', items: [
    link('/missions', 'new dossier', 'nouveau dossier', { icon: 'FilePlus', tabs: 'dossier' }),
    link('/dossier/frais', 'add costs per shipment (parking,telephone,others)', 'ajouter des frais par expédition (parking, téléphone, autres)', { icon: 'Coins' }),
    link('/dossier/km', 'km camion / km client', 'km camion / km client', { icon: 'Gauge' }),
    link('/dossier/turnover', 'turnover per dossier/week/month/truck/client', "chiffre d'affaires par dossier/semaine/mois/camion/client", { icon: 'TrendingUp', tabs: 'turnover' }),
    link('/dossier/historique', 'history', 'historique', { icon: 'History' }),
    link('/dossier/invoice', 'make invoice from dossier', 'facturer depuis le dossier', { icon: 'Receipt' }),
    link('/dossier/combiner', 'combination 2 dossier -> 1 invoice', 'regrouper 2 dossiers -> 1 facture', { icon: 'Layers' }),
    link('/dossier/deplacement', 'deplacement', 'déplacement', { icon: 'Route' }),
    link('/dossier/gasoil', 'combination periode of diesel action to dossier', 'rattacher les actions gasoil de la période au dossier', { icon: 'Fuel' }),
    link('/dossier/documents', 'Add documents like tryptic/cmr/packing list/invoices/BL/BAD', 'Ajouter des documents : triptyque/CMR/packing list/factures/BL/BAD', { icon: 'Paperclip' }),
  ] },
  { id: 'trucks', en: 'trucks', fr: 'camions', items: [
    link('/couts-camions', 'all costs', 'tous les coûts', { icon: 'Coins', end: true, children: [
      link('/maintenance', 'maintenance', 'entretien'),
      link('/couts-camions/pneus', 'pneus', 'pneus'),
      link('/gasoil', 'diesel', 'gasoil'),
      link('/couts-camions/adblue', 'adblue', 'adblue'),
      link('/couts-camions/peage', 'peage', 'péage'),
      link('/couts-camions/insurance', 'insurance', 'assurance'),
      link('/couts-camions/lease', 'lease', 'leasing'),
      link('/couts-camions/deprication', 'deprication', 'amortissement'),
    ] }),
    link('/documents', 'documents', 'documents', { icon: 'FolderOpen' }),
    link('/camions', 'history costs', 'historique des coûts', { icon: 'History', tabs: 'trucks', also: ['/camion/'] }),
    link('/alertes-vehicules', 'allarms like visite techn', 'alarmes (visite technique…)', { icon: 'Siren' }),
  ] },
  { id: 'drivers', en: 'Drivers', fr: 'Chauffeurs', items: [
    link('/chauffeurs/documents', 'Documents like passport and visa and cnss', 'Documents : passeport, visa et CNSS', { icon: 'FileText' }),
    link('/chauffeurs/alarmes', 'Allarms passport and visa', 'Alarmes passeport et visa', { icon: 'BellRing' }),
  ] },
  { id: 'office', en: 'Office', fr: 'Bureau', items: [
    link('/bureau/documents', 'documents juridique / leasing contracts/ cnss/ insurance documents/ transport license', 'documents juridiques / contrats de leasing / CNSS / assurances / licence de transport', { icon: 'Briefcase' }),
  ] },
  { id: 'results', en: 'results/analytic', fr: 'résultats/analyse', items: [
    link('/operations', 'operations', 'opérations', { icon: 'ClipboardList' }),
    link('/semaines', 'per semaine/month', 'par semaine/mois', { icon: 'CalendarDays' }),
  ] },
  { id: 'administration', en: 'Administration', fr: 'Administration', items: [
    link('/factures', 'invoices', 'factures', { icon: 'Receipt', tabs: 'invoices' }),
    link('/achats', 'achat', 'achats', { icon: 'ShoppingCart', tabs: 'achat', end: true }),
    link('/tous-les-couts', 'all costs', 'tous les coûts', { icon: 'Coins', end: true, tabs: 'costs', children: [
      link('/tous-les-couts/office', 'office', 'bureau'),
      link('/tous-les-couts/trucks', 'trucks', 'camions'),
      link('/tous-les-couts/shipments', 'shipments', 'expéditions'),
      link('/tous-les-couts/deplacement', 'deplacement', 'déplacement'),
      link('/tous-les-couts/salary', 'salary', 'salaires'),
    ] }),
    link('/clients', 'clients', 'clients', { icon: 'Contact' }),
    link('/devis', 'devis', 'devis', { icon: 'FileText' }),
    link('/bons-livraison', 'bon livrasion', 'bons de livraison', { icon: 'ClipboardCheck' }),
    link('/rh/employes', 'rh + paie', 'RH + paie', { icon: 'Users', tabs: 'rh', roles: ADMIN }),
  ] },
  { id: 'deplacement', en: 'deplacement', fr: 'déplacement', items: [
    link('/deplacements', 'overview per driver/dossier', 'vue par chauffeur/dossier', { icon: 'Route' }),
  ] },
  { id: 'cash', en: 'control cash', fr: 'contrôle caisse', to: '/caisse', icon: 'Banknote', tabs: 'cash' },
  { id: 'tmsa', en: 'TMSA', fr: 'TMSA', to: '/tmsa', icon: 'ShieldCheck' },
  { id: 'fuel-invoices', en: 'invoices nieves/shell/as24', fr: 'factures nieves/shell/as24', to: '/factures-carburant', icon: 'FileUp' },
  { id: 'driver-app', en: 'Application drivers', fr: 'Application chauffeurs', to: '/application-chauffeurs', icon: 'Smartphone' },
  { id: 'hv-holland', en: 'HV Holland', fr: 'HV Holland', to: '/hv-holland', icon: 'Handshake' },
];

// Barres d'onglets : les pages qui ne figurent pas dans la feuille Excel restent accessibles dans une page voisine.
// Libellés en français : la traduction anglaise est faite par le module i18n.
export const TAB_GROUPS = {
  stats: [{ to: '/rapport', label: 'Rapport global' }, { to: '/rapports', label: 'Rapport annuel' }],
  turnover: [{ to: '/dossier/turnover', label: "Chiffre d'affaires" }, { to: '/rentabilite', label: 'Rentabilité' }],
  costs: [{ to: '/tous-les-couts', label: 'Synthèse des coûts' }, { to: '/depenses', label: 'Dépenses' }],
  cash: [{ to: '/caisse', label: 'Caisse' }, { to: '/releve-bancaire', label: 'Relevé bancaire' }],
  dossier: [
    { to: '/missions', label: 'Missions' }, { to: '/locations', label: 'Locations' },
    { to: '/st/operations', label: 'Opérations sous-traitées' }, { to: '/st/sous-traitants', label: 'Sous-traitants' },
    { to: '/st/vehicules', label: 'Véhicules sous-traitants' }, { to: '/st/tonnage', label: 'Rapport tonnage' }, { to: '/st/paiements', label: 'Paiements sous-traitants' },
  ],
  trucks: [
    { to: '/camions', label: 'Camions' }, { to: '/calendrier', label: 'Calendrier' }, { to: '/disponibilite', label: 'Disponibilité' },
    { to: '/rapport-heures', label: 'Rapport des heures' }, { to: '/pannes', label: 'Pannes' }, { to: '/pieces', label: 'Pièces & stock' }, { to: '/mouvements-pieces', label: 'Mouvements de stock' },
  ],
  invoices: [
    { to: '/factures', label: 'Factures' }, { to: '/avoirs', label: 'Avoirs' }, { to: '/paiements', label: 'Paiements clients' },
    { to: '/releve-reglements', label: 'Relevé règlements' }, { to: '/releve-missions', label: 'Relevé missions client' },
  ],
  achat: [
    { to: '/achats', label: 'Achats' }, { to: '/achats/fournisseurs', label: 'Fournisseurs' }, { to: '/achats/articles', label: 'Articles & services' },
    { to: '/achats/paiements', label: 'Suivi paiements' }, { to: '/achats/releve', label: 'Relevé achats' },
  ],
  rh: [
    { to: '/rh/employes', label: 'Employés' }, { to: '/rh/pointage', label: 'Pointage' }, { to: '/rh/avances', label: 'Avances' }, { to: '/rh/primes', label: 'Primes & retenues' },
    { to: '/rh/paie', label: 'Paie' }, { to: '/rh/contrats', label: 'Contrats' }, { to: '/rh/alertes', label: 'Alertes RH' },
  ].map((t) => ({ ...t, roles: ADMIN })),
};

const allowed = (x, role) => !x.roles || x.roles.includes(role);

/** Menu visible pour un rôle (éléments réservés retirés, sections vides retirées). */
export function menuFor(role) {
  return MENU.filter((s) => allowed(s, role)).map((s) => {
    if (!s.items) return s;
    const items = s.items.filter((i) => allowed(i, role)).map((i) => (i.children ? { ...i, children: i.children.filter((c) => allowed(c, role)) } : i));
    return { ...s, items };
  }).filter((s) => !s.items || s.items.length);
}

/** Tous les liens (sections à lien unique, éléments et sous-éléments). */
export function allLinks(sections) {
  return sections.flatMap((s) => (s.items ? s.items.flatMap((i) => [i, ...(i.children || [])]) : [s]));
}

export function findSoon(key) {
  return allLinks(MENU).find((l) => l.soon === key) || null;
}

const pathMatches = (to, path, end) => (end ? path === to : path === to || path.startsWith(`${to}/`));

/** Un élément est actif sur sa page, sur les onglets de sa page et sur ses préfixes supplémentaires (ex. /camion/:id). */
export function isItemActive(item, path) {
  if (pathMatches(item.to, path, item.end)) return true;
  if (item.tabs && TAB_GROUPS[item.tabs].some((t) => t.to === path)) return true;
  return (item.also || []).some((p) => path.startsWith(p));
}

/** Barre d'onglets de la page courante (filtrée par rôle), ou null. */
export function tabGroupFor(path, role) {
  const group = Object.values(TAB_GROUPS).find((tabs) => tabs.some((t) => t.to === path));
  if (!group) return null;
  const visible = group.filter((t) => allowed(t, role));
  return visible.some((t) => t.to === path) ? visible : null;
}
