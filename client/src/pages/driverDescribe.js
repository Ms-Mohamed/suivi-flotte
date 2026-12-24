// Application chauffeurs, côté bureau : transforme un relevé brut (type + action + data) en fiche lisible
// (catégorie, titre, champs libellés, liens). Aucune dépendance React : testé par driverDescribe.test.js.
import { L, n2 } from '../format.js';
import { estDepense } from '../../../shared/depense.js';

/** Catégories affichées en filtres ; `icon` = nom d'icône lucide choisi dans l'écran. */
export const CATS = {
  trip: { label: () => L('Trip', 'Voyage'), icon: 'Route', tone: 'info' },
  fuel: { label: () => L('Fuel', 'Carburant'), icon: 'Fuel', tone: 'warn' },
  cost: { label: () => L('Expenses', 'Frais'), icon: 'Wallet', tone: 'pos' },
  check: { label: () => L('Checks', 'Contrôles'), icon: 'ClipboardCheck', tone: 'info' },
  report: { label: () => L('Reports', 'Rapports'), icon: 'FileText', tone: 'info' },
  sos: { label: () => L('Emergencies', 'Urgences'), icon: 'Siren', tone: 'neg' },
  message: { label: () => L('Messages', 'Messages'), icon: 'MessageSquare', tone: 'info' },
};

const TRIP_TITLES = {
  bateau: () => L('Ferry', 'Bateau'), port: () => L('Arrived at the port', 'Arrivée au port'), client_arr: () => L('Arrived at the client', 'Arrivée chez le client'),
  client_dep: () => L('Left the client (delivery)', 'Départ du client (livraison)'), douane_arr: () => L('Arrived at customs', 'Arrivée à la douane'), douane_dep: () => L('Customs cleared', 'Douane passée'),
  poids: () => L('Weighing', 'Pesée'), reservoir: () => L('Tank level', 'Niveau du réservoir'), passation: () => L('Trailer handover', 'Passation de remorque'),
  client_charge: () => L('Left the client (loaded)', 'Départ du client (chargé)'), remorque: () => L('Trailer photo', 'Photo de la remorque'), camion: () => L('Truck photo', 'Photo du camion'),
};
const CHECKS = [['authorisations', () => L('Authorisations', 'Autorisations')], ['cmr', () => 'CMR'], ['ma', () => 'MA'], ['tryptique', () => L('Tryptic', 'Triptyque')]];

/** Nom de chaque photo : le téléphone envoie les libellés en français, dans l'ordre des photos. */
const PHOTO_NAMES = {
  Camion: () => L('Truck', 'Camion'), Remorque: () => L('Trailer', 'Remorque'), 'Problème': () => L('Problem', 'Problème'), CMR: () => 'CMR', 'CMR signé': () => L('Signed CMR', 'CMR signé'),
  'Plomb / scellé': () => L('Seal', 'Plomb / scellé'), Marchandise: () => L('Goods', 'Marchandise'), 'Packing list': () => 'Packing list', 'Billet du bateau': () => L('Ferry ticket', 'Billet du bateau'),
  Ticket: () => L('Fuel ticket', 'Ticket'), 'Reçu': () => L('Receipt', 'Reçu'), Situation: () => L('Situation', 'Situation'), 'Remorque + scellé': () => L('Trailer + seal', 'Remorque + scellé'), 'Billet / reçu': () => L('Ticket / receipt', 'Billet / reçu'),
};
const photoName = (fr) => (PHOTO_NAMES[fr] ? PHOTO_NAMES[fr]() : String(fr || ''));
/** Nom de la i-ème photo. Son rang d'origine est dans le nom du fichier (« …-2.jpg ») : une photo refusée en route ne décale pas les suivantes. */
export function photoLabel(l, i) {
  const names = l.data?.photos || l.data?.pieces; if (!Array.isArray(names)) return '';
  const rank = /-(\d+)\.\w+$/.exec(l.photos?.[i]?.nom || '');
  return photoName(names[rank ? Number(rank[1]) - 1 : i]);
}

const isEur = (d) => String(d?.devise || '').toLowerCase() === 'eur';
const money = (v, d) => `${n2(v)} ${isEur(d) ? '€' : 'MAD'}`;
const row = (rows, label, value) => { if (value !== undefined && value !== null && value !== '' && value !== 0) rows.push([label, String(value)]); };

/** @returns {{cat:string,title:string,rows:string[][],yesNo?:{label:string,ok:boolean}[],links:{kind:string,id:string}[],needsValidation:boolean}} */
export function describeLog(l) {
  const d = l.data || {}; const rows = []; const links = []; let cat = 'trip'; let title = '';
  const type = l.type; const a = l.action || '';
  if (type === 'debut') {
    title = L('Start of day', 'Début de journée');
    row(rows, L('Odometer', 'Compteur'), l.km ? `${Math.round(l.km).toLocaleString('fr-FR')} km` : ''); row(rows, L('Place', 'Lieu'), d.lieu); row(rows, L('Truck condition', 'État du camion'), d.etat);
    if (l.reservoir) row(rows, L('Tank', 'Réservoir'), `${l.reservoir} %`);
  } else if (type === 'fin' && a === 'rapport') {
    cat = 'report'; title = L('End-of-day report', 'Rapport de fin de journée');
    row(rows, L('Odometer', 'Compteur'), l.km ? `${Math.round(l.km).toLocaleString('fr-FR')} km` : ''); row(rows, L('Truck condition', 'État du camion'), d.etat);
    row(rows, L('Problems', 'Problèmes'), Array.isArray(d.problemes) ? d.problemes.join(', ') : d.problemes); row(rows, L('Parked at', 'Stationné à'), [d.lieu, d.pays].filter(Boolean).join(', '));
  } else if (type === 'fin') {
    title = L('Arrived', 'Arrivée'); row(rows, L('Odometer', 'Compteur'), l.km ? `${Math.round(l.km).toLocaleString('fr-FR')} km` : ''); row(rows, L('Place', 'Lieu'), d.lieu);
  } else if (type === 'plein') {
    cat = 'fuel'; title = l.produit === 'adblue' ? L('AdBlue fill-up', 'Plein AdBlue') : L('Diesel fill-up', 'Plein gasoil');
    row(rows, L('Quantity', 'Quantité'), `${n2(l.litres)} L`); row(rows, L('Odometer', 'Compteur'), l.km ? `${Math.round(l.km).toLocaleString('fr-FR')} km` : ''); row(rows, L('Station', 'Station'), d.lieu);
    if (l.montant) { row(rows, L('Amount', 'Montant'), `${n2(l.montant)} MAD`); row(rows, L('Price per litre', 'Prix au litre'), l.litres ? `${n2(l.montant / l.litres)} MAD` : ''); }
    if (l.operation) links.push({ kind: 'operation', id: String(l.operation._id || l.operation) });
  } else if (type === 'controle' || type === 'document') {
    cat = 'check'; title = type === 'document' ? L('Document', 'Document') : L('Truck / trailer check', 'Contrôle camion / remorque');
    row(rows, L('Trailer', 'Remorque'), l.remorque); if (l.reservoir) row(rows, L('Tank', 'Réservoir'), `${l.reservoir} %`);
  } else if (type === 'evenement' && a === 'frais') {
    cat = 'cost'; title = `${L('Expense', 'Frais')} · ${d.genre || ''}`.replace(/ · $/, '');
    row(rows, L('Direction', 'Sens'), d.sens); row(rows, L('Amount', 'Montant'), money(l.montant, d));
    if (isEur(d) && d.montantMad) row(rows, L('Converted', 'Converti'), `${n2(d.montantMad)} MAD`);
    if (d.imputeDossier) row(rows, L('Dossier', 'Dossier'), L('Added to the dossier driver costs', 'Ajouté aux dépenses chauffeur du dossier'));
  } else if (type === 'evenement' && a === 'deplacement') {
    const arrive = d.etape === 'arrivee'; cat = 'cost'; title = arrive ? L('Travel without the truck · arrived', 'Déplacement sans camion · arrivé') : L('Travel without the truck', 'Déplacement sans camion');
    row(rows, L('Trip', 'Trajet'), [d.de, d.vers].filter(Boolean).join(' → ')); row(rows, L('Reason', 'Motif'), d.but); row(rows, L('Transport', 'Transport'), d.moyen);
    if (arrive && d.minutes > 0) row(rows, L('Duration', 'Durée'), `${Math.floor(d.minutes / 60)} h ${String(d.minutes % 60).padStart(2, '0')}`);
    if (!arrive) row(rows, L('Price', 'Prix'), l.montant > 0 ? money(l.montant, d) : L('Free', 'Gratuit'));
    if (isEur(d) && d.montantMad) row(rows, L('Converted', 'Converti'), `${n2(d.montantMad)} MAD`);
    row(rows, L('Dossier', 'Dossier'), d.imputeDossier ? `${d.dossier || ''} — ${L('added to the driver costs', 'ajouté aux dépenses chauffeur')}` : d.dossier);
  } else if (type === 'evenement' && a === 'sos') {
    cat = 'sos'; title = `${L('Emergency', 'Urgence')} · ${d.genre || ''}`.replace(/ · $/, '');
    row(rows, L('Truck can drive', 'Le camion peut rouler'), d.roule === false ? L('No — immobilised', 'Non — immobilisé') : L('Yes', 'Oui'));
    if (d.panneId) links.push({ kind: 'panne', id: String(d.panneId) });
  } else if (type === 'evenement' && a === 'message') {
    cat = 'message'; title = L('Message to the office', 'Message au bureau'); row(rows, L('Message', 'Message'), d.texte || l.note);
  } else if (type === 'evenement') {
    title = (TRIP_TITLES[a] && TRIP_TITLES[a]()) || a || L('Event', 'Événement');
    row(rows, L('Direction', 'Sens'), d.sens || d.quand); row(rows, L('Port', 'Port'), d.port || d.douane); row(rows, L('Place', 'Lieu'), d.lieu);
    row(rows, L('Weight', 'Poids'), d.kg ? `${Math.round(d.kg).toLocaleString('fr-FR')} kg` : ''); row(rows, L('Tank', 'Réservoir'), d.litres ? `${n2(d.litres)} L` : '');
    row(rows, L('Received by', 'Réceptionné par'), d.recepteur); row(rows, L('Reservations', 'Réserves'), d.reserves);
    row(rows, L('Odometer', 'Compteur'), l.km ? `${Math.round(l.km).toLocaleString('fr-FR')} km` : ''); row(rows, L('Seal no.', 'N° de scellé'), d.scelle);
    row(rows, L('Condition', 'État'), d.etat); row(rows, L('Problem', 'Problème'), d.probleme);
  } else title = type;
  if (Array.isArray(d.manquantes) && d.manquantes.length) row(rows, L('Missing photos', 'Photos manquantes'), d.manquantes.map(photoName).join(', '));
  if (l.note && cat !== 'message') row(rows, L('Driver note', 'Note du chauffeur'), l.note);
  const yesNo = type === 'controle' ? CHECKS.map(([k, lab]) => ({ label: lab(), ok: !!l.checklist?.[k] })) : undefined;
  const needsValidation = !l.valide && (type === 'plein' || estDepense(l));
  return { cat, title, rows, yesNo, links, needsValidation };
}

/** Filtre + recherche : `cats` ensemble de catégories actives (vide = toutes). */
export function filterLogs(logs, { cats = new Set(), onlyPending = false, onlyPhotos = false, query = '' } = {}) {
  const q = query.trim().toLowerCase();
  return logs.filter((l) => {
    const m = describeLog(l);
    if (cats.size && !cats.has(m.cat)) return false;
    if (onlyPending && !(m.needsValidation || !l.valide)) return false;
    if (onlyPhotos && !(l.photos || []).length) return false;
    if (q && ![m.title, l.note, ...m.rows.flat()].join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
}

/** Totaux par catégorie pour les pastilles de filtre. */
export const countByCat = (logs) => logs.reduce((acc, l) => { const c = describeLog(l).cat; acc[c] = (acc[c] || 0) + 1; return acc; }, {});
