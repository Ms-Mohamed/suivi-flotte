// Coûts (menus « trucks › all costs », « Administration › all costs », « invoices nieves/shell/as24 »).
import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { requireRole } from '../auth.js';
import { Truck, Entry, Operation, getSettings } from '../models.js';
import { CODE_GAZOLE, MONTH_RE, montantBase, isOpsMonth, OPS_CODES, addMonths, localDate } from '../../../shared/calc.js';
import { r2 } from '../../../shared/doc.js';
import { wrap, httpError, plain } from './util.js';
import { Depense, Mission, Bulletin } from './models.js';
import { looseKey, as24PlateKey, pdfRows, parseAs24, nievesColumns, parseNieves } from './fuelFormats.js';
import { rawUpload } from './files.js';
import { createAchatForImport } from './links.js';
import { CODE_PEAGE, costCategory, dayRange, refreshLinkedCosts, planDossierLinks, linkOpsToDossiers } from './dossiers.js';

/** Catégories de coûts camion de la feuille Excel → compte du plan comptable. */
export const TRUCK_COST_CODES = { maintenance: '61330000', pneus: '61222000', diesel: CODE_GAZOLE, adblue: CODE_GAZOLE, peage: CODE_PEAGE, insurance: '61340000', lease: '61310000', deprication: '61900000' };
export const TRUCK_CATS = Object.keys(TRUCK_COST_CODES);
const CODE_TO_CAT = { '61330000': 'maintenance', '61222000': 'pneus', '61340000': 'insurance', '61310000': 'lease', '61900000': 'deprication' };
const DEPENSE_TO_CAT = { 'Pneumatiques': 'pneus', 'Assurance': 'insurance', 'Péages': 'peage', 'Réparations': 'maintenance', 'Carburant (divers)': 'diesel' };
const VARIABLE = new Set(OPS_CODES);
const emptyCats = () => Object.fromEntries(TRUCK_CATS.map((c) => [c, 0]));

function monthRange(q) {
  const from = q.from || localDate().slice(0, 7); const to = q.to || from;
  if (!MONTH_RE.test(from) || !MONTH_RE.test(to) || to < from) throw httpError(400, 'Période invalide (AAAA-MM)');
  const months = []; for (let m = from; m <= to && months.length < 120; m = addMonths(m, 1)) months.push(m);
  return { from, to, months };
}

/** Coûts par camion et par catégorie sur une suite de mois : fiche mensuelle + opérations datées + dépenses rattachées au camion. */
export async function truckCosts(months) {
  const [trucks, entries, ops, deps, settings] = await Promise.all([
    Truck.find({}).sort({ immatriculation: 1 }).lean(), Entry.find({ month: { $in: months } }).lean(),
    Operation.find({ month: { $in: months }, supprime: { $ne: true } }).lean(),
    Depense.find({ truck: { $ne: null }, date: { $gte: `${months[0]}-01`, $lte: `${months[months.length - 1]}-31` } }).lean(), getSettings(),
  ]);
  const rows = new Map(trucks.map((t) => [String(t._id), { truck: String(t._id), immatriculation: t.immatriculation, byCat: emptyCats() }]));
  const add = (truck, cat, v) => { const r = rows.get(String(truck)); if (r && cat && v) r.byCat[cat] = r2(r.byCat[cat] + v); };
  const s = plain(settings);
  for (const e of entries) {
    const opsMonth = isOpsMonth(e.month, s);
    for (const [cat, code] of Object.entries(TRUCK_COST_CODES)) {
      if (cat === 'adblue' || (opsMonth && VARIABLE.has(code))) continue;
      add(e.truck, cat, montantBase(e, code));
    }
  }
  for (const o of ops) add(o.truck, costCategory(o) || CODE_TO_CAT[o.code], o.montant);
  for (const d of deps) add(d.truck, DEPENSE_TO_CAT[d.categorie], d.montant);
  const items = [...rows.values()].map((r) => ({ ...r, total: r2(Object.values(r.byCat).reduce((a, b) => a + b, 0)) }));
  const totals = emptyCats(); for (const r of items) for (const c of TRUCK_CATS) totals[c] = r2(totals[c] + r.byCat[c]);
  return { items, totals: { ...totals, total: r2(items.reduce((a, r) => a + r.total, 0)) } };
}

// ---------- Import des factures Nieves / Shell / AS24 ----------
export const FOURNISSEURS = { nieves: 'Nieves', shell: 'Shell', as24: 'AS24' };
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const HEADERS = {
  date: /^(date|datum|transaction date|date transaction|date de transaction|fecha)\b/,
  plate: /(immat|plaque|plate|kenteken|registration|vehicle|vehicule|matricula|license)/,
  product: /(produit|product|article|description|omschrijving|libelle|producto)/,
  litres: /(litre|liter|quantit|qty|volume|cantidad|aantal)/,
  montant: /(montant|amount|bedrag|total|importe|ttc|prix total|net)/,
  ref: /(facture|invoice|factuur|ticket|bon|reference|ref)/,
};
export const toNumber = (v) => {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[^\d,.-]/g, '');
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s); return Number.isFinite(n) ? n : 0;
};
export const toDate = (v) => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return '';
};
export const fuelCategory = (product) => (/adblue|ad blue|urea/i.test(product) ? 'adblue' : /toll|peage|péage|autoroute|tol\b|maut|telepeage|télépéage|viaduc|tunnel|vignette/i.test(product) ? 'peage' : 'diesel');

export function splitCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = [';', '\t', ','].map((c) => [c, lines[0].split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const parse = (line) => { const out = []; let cur = ''; let q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };
  return lines.map(parse);
}
async function readTable(buf, filename) {
  if (/\.xlsx$/i.test(filename)) {
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(buf); } catch { throw httpError(400, 'Fichier Excel (.xlsx) illisible'); }
    const ws = wb.worksheets[0]; if (!ws) throw httpError(400, 'Le classeur est vide');
    const rows = []; ws.eachRow((row) => { rows.push(row.values.slice(1).map((v) => (v && typeof v === 'object' && !(v instanceof Date) ? v.result ?? v.text ?? '' : v ?? ''))); });
    return rows;
  }
  if (/\.(csv|txt)$/i.test(filename)) return splitCsv(buf.toString('utf8'));
  throw httpError(400, 'Format non accepté (XLSX ou CSV)');
}

/** Lit un relevé et le ramène à des lignes normalisées : PDF AS24 (carburant + télépéage), Excel Nieves, ou tableau générique (CSV/Excel Shell…). */
async function readStatement(buf, filename, fournisseur) {
  if (/\.pdf$/i.test(filename)) {
    if (!buf.subarray(0, 4).toString('latin1').startsWith('%PDF')) throw httpError(400, 'PDF invalide');
    const { rows, controle } = parseAs24(await pdfRows(buf));
    if (!rows.length) throw httpError(400, 'Aucune transaction AS24 reconnue dans ce PDF');
    return { fournisseur: 'as24', eur: true, rows, controle, keyOf: as24PlateKey };
  }
  const table = await readTable(buf, filename);
  if (table.length < 2) throw httpError(400, 'Aucune ligne à importer');
  const nc = nievesColumns(table[0]);
  if (nc) return { fournisseur: 'nieves', eur: true, ...parseNieves(table, nc), keyOf: looseKey };
  if (fournisseur === 'auto') throw httpError(400, 'Format non reconnu : choisissez le fournisseur (Nieves, Shell ou AS24)');
  const head = table[0].map(norm); const col = {};
  for (const [k, re] of Object.entries(HEADERS)) { const i = head.findIndex((h, idx) => re.test(h) && !Object.values(col).includes(idx)); if (i >= 0) col[k] = i; }
  for (const k of ['date', 'plate', 'montant']) if (col[k] === undefined) throw httpError(400, `Colonne introuvable : ${k === 'plate' ? 'immatriculation' : k} (en-têtes reconnus : date, immatriculation/kenteken, produit, litres, montant)`);
  const rows = table.slice(1).map((r, i) => ({ r, i })).filter(({ r }) => r.some((c) => String(c ?? '').trim())).slice(0, 5000).map(({ r, i }) => {
    const montant = r2(toNumber(r[col.montant])); const ref = col.ref !== undefined ? String(r[col.ref] ?? '').trim() : '';
    return { ligne: i + 2, date: toDate(r[col.date]), heure: '', plate: String(r[col.plate] ?? '').trim(), product: col.product !== undefined ? String(r[col.product] ?? '') : 'Diesel', litres: col.litres !== undefined ? toNumber(r[col.litres]) : 0, ht: montant, ttc: montant, ref, uid: ref, station: '' };
  });
  return { fournisseur, eur: false, rows, controle: null, keyOf: looseKey };
}

/** Lit la facture : rattache chaque ligne à un camion (par plaque) et à une catégorie (gasoil / AdBlue / péage), convertit les EUR en MAD. */
async function parseFuelInvoice(buf, filename, fournisseur, base = 'ht') {
  const src = await readStatement(buf, filename, fournisseur);
  fournisseur = src.fournisseur;
  const taux = src.eur ? Number(plain(await getSettings()).tauxEurMad) || 10.8 : 1;
  const trucks = new Map((await Truck.find({}).lean()).map((t) => [looseKey(t.immatriculation), t]));
  const seen = new Map();
  const rows = src.rows.slice(0, 5000).map((x, i) => {
    const truck = trucks.get(src.keyOf(x.plate)); const categorie = fuelCategory(x.product);
    const origine = r2(base === 'ttc' ? x.ttc : x.ht); const montant = r2(origine * taux);
    const k = [fournisseur, x.date, x.heure, src.keyOf(x.plate), norm(x.product), x.litres, x.ht, x.uid].join('|');
    const n = (seen.get(k) || 0) + 1; seen.set(k, n);
    const erreur = !x.date ? 'Date illisible' : !truck ? `Camion ${x.plate || '?'} inconnu` : !(montant > 0) ? 'Montant manquant' : '';
    return { ligne: x.ligne || i + 1, date: x.date, heure: x.heure, immatriculation: x.plate, truck: truck ? String(truck._id) : null, produit: x.product, categorie, litres: x.litres, montant, origine, devise: src.eur ? 'EUR' : '', taux, ref: x.ref, lieu: x.station, ok: !erreur, erreur, importKey: crypto.createHash('sha1').update(`${k}|${n}`).digest('hex') };
  });
  const existing = new Set((await Operation.find({ 'meta.importKey': { $in: rows.map((x) => x.importKey) } }, { 'meta.importKey': 1 }).lean()).map((o) => o.meta.importKey));
  for (const x of rows) if (existing.has(x.importKey)) { x.doublon = true; x.ok = false; x.erreur = 'Déjà importée'; }
  // Plein déjà déclaré par le chauffeur (application) et validé : la ligne de facture le complète au lieu d'en créer un second.
  const fuel = rows.filter((x) => x.ok && x.categorie !== 'peage' && x.litres > 0);
  if (fuel.length) {
    const dates = fuel.map((x) => x.date).sort();
    const driverOps = await Operation.find({ kind: 'plein', supprime: { $ne: true }, 'meta.driverLogId': { $exists: true }, 'meta.importKey': { $exists: false }, date: { $gte: dates[0], $lte: dates[dates.length - 1] } }).lean();
    const used = new Set();
    for (const x of fuel) {
      const op = driverOps.find((o) => !used.has(String(o._id)) && String(o.truck) === x.truck && o.date === x.date && Math.abs((o.meta?.litres || 0) - x.litres) <= x.litres * 0.02);
      if (op) { used.add(String(op._id)); x.fusion = String(op._id); x.info = 'Plein déjà déclaré par le chauffeur : complété avec le montant de la facture'; }
    }
  }
  return { rows, fournisseur, controle: src.controle, taux: src.eur ? taux : null };
}
const opFromRow = (x, fournisseur, par) => ({
  truck: x.truck, date: x.date, month: x.date.slice(0, 7), montant: x.montant, km: 0, createdBy: par,
  code: x.categorie === 'peage' ? CODE_PEAGE : CODE_GAZOLE, kind: x.categorie === 'peage' ? 'voyage' : 'plein',
  note: `${FOURNISSEURS[fournisseur]} — ${x.produit}`.slice(0, 200), voyage: '',
  meta: { source: 'externe', station: FOURNISSEURS[fournisseur], bon: x.ref, produit: x.categorie, litres: x.litres, prixLitre: x.litres ? r2(x.montant / x.litres) : 0, importKey: x.importKey, fournisseur, lieu: x.lieu, heure: x.heure, ...(x.devise ? { devise: x.devise, montantOrigine: x.origine, tauxEur: x.taux } : {}) },
  historique: [{ at: new Date(), par, action: 'import' }],
});

// Une seule validation d'import à la fois : sans cela, deux clics (ou deux utilisateurs) sur le même fichier enregistreraient chaque ligne deux fois.
let commitQueue = Promise.resolve();
const exclusive = (fn) => { const run = commitQueue.then(fn); commitQueue = run.catch(() => {}); return run; };

export function mountCouts(r) {
  r.get('/couts/camions', wrap(async (req, res) => {
    const { from, to, months } = monthRange(req.query);
    const type = req.query.type ? String(req.query.type) : '';
    if (type && !TRUCK_CATS.includes(type)) throw httpError(400, 'Catégorie inconnue');
    const out = await truckCosts(months);
    res.json({ from, to, months, type, categories: TRUCK_CATS, ...out });
  }));

  r.get('/couts/global', wrap(async (req, res) => {
    const range = dayRange(req.query);
    const from = req.query.from || `${new Date().getFullYear()}-01-01`; const to = req.query.to || localDate();
    const { months } = monthRange({ from: from.slice(0, 7), to: to.slice(0, 7) });
    const [deps, missions, bulletins, trucks] = await Promise.all([
      Depense.find({ truck: null, date: { $gte: from, $lte: to } }).sort({ date: -1 }).lean(),
      Mission.find({ statut: { $nin: ['annulee', 'brouillon'] } }).populate('client', 'nom').lean(),
      Bulletin.find({ statut: { $in: ['validee', 'payee'] }, periode: { $in: months } }).populate('employe', 'nom').lean(),
      truckCosts(months),
    ]);
    const inR = (d) => d && d >= range.from && d <= range.to && d >= from && d <= to;
    const lignes = {
      office: deps.map((d) => ({ date: d.date, libelle: d.libelle, categorie: d.categorie, montant: d.montant })),
      trucks: trucks.items.filter((t) => t.total).map((t) => ({ libelle: t.immatriculation, montant: t.total, detail: t.byCat })),
      shipments: missions.filter((m) => inR(m.dateMission)).map((m) => ({ date: m.dateMission, libelle: `${m.ref} — ${m.client?.nom || ''}`, montant: r2((m.coutTotal || 0) - (m.coutsLies || 0) - (m.trajets || []).reduce((s, t) => s + (t.depensesChauffeur || 0), 0)) })).filter((x) => x.montant),
      deplacement: missions.flatMap((m) => (m.trajets || []).map((t) => ({ date: t.dateDepart || m.dateMission, libelle: `${m.ref} ${[t.depart, t.arrivee].filter(Boolean).join(' → ')}`, montant: t.depensesChauffeur || 0 }))).filter((x) => x.montant && inR(x.date)),
      salary: bulletins.map((b) => ({ date: b.periode, libelle: b.employe?.nom || '', montant: b.brut })),
    };
    const totals = Object.fromEntries(Object.entries(lignes).map(([k, v]) => [k, r2(v.reduce((s, x) => s + x.montant, 0))]));
    res.json({ from, to, totals: { ...totals, total: r2(Object.values(totals).reduce((a, b) => a + b, 0)) }, lignes });
  }));

  const canImport = requireRole('saisie');
  const fuelImport = (commit) => { const work = async (req, res) => {
    const demande = String(req.query.fournisseur || 'auto');
    if (demande !== 'auto' && !FOURNISSEURS[demande]) throw httpError(400, 'Fournisseur inconnu (Nieves, Shell ou AS24)');
    const base = req.query.base === 'ttc' ? 'ttc' : 'ht';
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw httpError(400, 'Fichier vide');
    let filename; try { filename = decodeURIComponent(String(req.headers['x-filename'] || '')); } catch { throw httpError(400, 'Nom de fichier invalide'); }
    const { rows, fournisseur, controle, taux } = await parseFuelInvoice(req.body, filename, demande, base);
    const valid = rows.filter((x) => x.ok);
    const kpis = { lignes: rows.length, valides: valid.length, erreurs: rows.length - valid.length, montant: r2(valid.reduce((s, x) => s + x.montant, 0)) };
    const inconnus = [...new Map(rows.filter((x) => !x.truck).map((x) => [as24PlateKey(x.immatriculation), x.immatriculation || '?'])).values()];   // une plaque écrite de plusieurs façons n'est listée qu'une fois
    if (!commit) {
      const plan = await planDossierLinks(valid);
      valid.forEach((x, i) => { x.dossier = plan[i].mission?.ref || ''; x.dossierEtat = plan[i].etat; x.dossierRefs = plan[i].refs; });
    }
    if (!commit) return res.json({ rows, kpis, fournisseur, fournisseurNom: FOURNISSEURS[fournisseur], controle, taux, inconnus });
    const par = req.user.nom || req.user.email;
    const fresh = valid.filter((x) => !x.fusion);
    let created = []; let achat = null;
    try {
      created = fresh.length ? await Operation.insertMany(fresh.map((x) => opFromRow(x, fournisseur, par))) : [];
      achat = await createAchatForImport(created, { fournisseurNom: FOURNISSEURS[fournisseur], filename });
    } catch (e) {   // pas de transaction (MongoDB seul) : on retire les lignes déjà écrites pour qu'un nouvel essai reparte de zéro
      if (created.length) await Operation.deleteMany({ _id: { $in: created.map((o) => o._id) } });
      throw e;
    }
    const dossiers = await linkOpsToDossiers(created, par);
    for (const x of valid.filter((v) => v.fusion)) {
      const o = opFromRow(x, fournisseur, par);
      await Operation.updateOne({ _id: x.fusion }, { $set: { montant: o.montant, 'meta.importKey': o.meta.importKey, 'meta.station': o.meta.station, 'meta.bon': o.meta.bon, 'meta.fournisseur': fournisseur, 'meta.prixLitre': o.meta.prixLitre, 'meta.source': 'externe' },
        $push: { historique: { at: new Date(), par, action: 'import', details: `Montant de la facture ${o.meta.station}` } } });
      await refreshLinkedCosts(x.fusion);
    }
    res.json({ crees: fresh.length, completes: valid.length - fresh.length, ignores: rows.length - valid.length, kpis, fournisseur, inconnus, dossiers, achat });
  }; return wrap((req, res) => (commit ? exclusive(() => work(req, res)) : work(req, res))); };
  r.post('/import-carburant/apercu', canImport, rawUpload, fuelImport(false));
  r.post('/import-carburant/valider', canImport, rawUpload, fuelImport(true));
}
