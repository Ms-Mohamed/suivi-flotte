// Lecteurs des relevés fournisseurs : Nieves (Excel espagnol) et AS24 (PDF : carburant + télépéage PASSango).
// Fonctions pures : elles renvoient des lignes normalisées, le rattachement au camion et les doublons sont gérés par couts.js.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (s) => { const n = Number(String(s ?? '').replace(/[^\d.,-]/g, '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const DATE_FR = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const DATETIME_FR = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2})$/;
const isoFromFr = (d, m, y) => `${y}-${m}-${d}`;

/** Clé de comparaison d'une plaque : lettres et chiffres seulement (« 48213-A-40 » = « 48213A40 »). */
export const looseKey = (plate) => String(plate ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Plaque telle qu'écrite par AS24 : « MA- 11784D40 » (préfixe pays) ou « 4179 - D40 » → clé sans préfixe pays. */
export const as24PlateKey = (plate) => looseKey(plate).replace(/^MA(?=\d+[A-Z]\d+$)/, '');

// ---------- Lecture du PDF : fragments de texte avec leur position ----------
/** Retourne, pour chaque page, les lignes (fragments regroupés par ordonnée, triés de gauche à droite). */
export async function pdfRows(buf) {
  let doc;
  try { doc = await getDocument({ data: new Uint8Array(buf), useSystemFonts: false, isEvalSupported: false, verbosity: 0 }).promise; }
  catch { throw Object.assign(new Error('PDF illisible'), { status: 400 }); }
  const pages = [];
  for (let p = 1; p <= Math.min(doc.numPages, 60); p++) {
    const { items } = await (await doc.getPage(p)).getTextContent();
    const rows = [];
    for (const it of items) {
      const str = it.str.trim(); if (!str) continue;
      const y = Math.round(it.transform[5]); const x = Math.round(it.transform[4]);
      const row = rows.find((r) => Math.abs(r.y - y) <= 1);
      if (row) row.cells.push({ x, str }); else rows.push({ y, cells: [{ x, str }] });
    }
    for (const r of rows) r.cells.sort((a, b) => a.x - b.x);
    pages.push(rows.sort((a, b) => b.y - a.y));
  }
  return pages;
}

const lastNumbers = (cells, k) => cells.filter((c) => /^-?[\d\s]+[.,]\d+$/.test(c.str)).slice(-k).map((c) => num(c.str));

/**
 * Relevé AS24 : section « transactions des cartes » (gasoil / AdBlue par plaque) puis « PASSango » (télépéage par plaque).
 * Les montants sont ceux de la monnaie de paiement (EUR), hors TVA (ht) et TVA comprise (ttc).
 * `controle` compare la somme lue aux totaux imprimés sur le relevé, pour détecter une ligne oubliée.
 */
export function parseAs24(pages) {
  const rows = []; const controle = { carburant: { lu: 0, attendu: null }, peage: { lu: 0, attendu: null } };
  let plate = ''; let product = ''; let mode = '';
  for (const page of pages) {
    for (const { cells } of page) {
      const first = cells[0]?.str || '';
      if (/^Lijst der transacties|Liste des transactions/i.test(first)) { mode = 'fuel'; continue; }
      if (/^PASSango/i.test(first)) { mode = 'toll'; plate = ''; continue; }
      if (mode === 'fuel') {
        const card = first.match(/^\*\s*(\d{4}-\d)\s+(.+)$/);
        if (card) { plate = card[2]; continue; }
        if (/^Totaal contractnr/i.test(first)) { controle.carburant.attendu = lastNumbers(cells, 2)[1] ?? null; continue; }
        const prod = cells.find((c) => c.x >= 60 && c.x < 100 && /^\d{2}\s+(AD\s?Blue|Diesel)/i.test(c.str));
        if (prod) product = /blue/i.test(prod.str) ? 'AdBlue' : 'Diesel';
        const when = cells.find((c) => DATETIME_FR.test(c.str));
        if (!when || !plate || !product) continue;
        const eur = cells.findIndex((c) => /^[A-Z]{3}$/.test(c.str));
        const [ht, ttc] = lastNumbers(cells, 2);
        if (eur < 1 || ttc === undefined) continue;
        const [, d, m, y, time] = when.str.match(DATETIME_FR);
        const station = cells.find((c) => c.x >= 105 && c.x < 190 && /[A-Za-z]{3}/.test(c.str))?.str || '';
        rows.push({ date: isoFromFr(d, m, y), heure: time, plate, product, litres: num(cells[eur - 1].str), ht, ttc, ref: '', uid: time, station });
        controle.carburant.lu = r2(controle.carburant.lu + ttc);
      } else if (mode === 'toll') {
        const head = first.match(/^MA-?\s*(\S.*)$/);
        if (head && !/^Totaal/i.test(first)) plate = head[1];
        if (/^Totaal \d{2}\/\d{2}\/\d{4}/i.test(first)) { controle.peage.attendu = lastNumbers(cells, 2)[1] ?? null; continue; }
        const day = cells.find((c) => DATE_FR.test(c.str)); if (!day || !plate) continue;
        const [km, ht, ttc] = lastNumbers(cells.filter((c) => c.x > 400), 3);
        if (ttc === undefined) continue;
        const [, d, m, y] = day.str.match(DATE_FR);
        const ref = cells.find((c) => c.x >= 225 && c.x < 300)?.str || ''; const region = cells.find((c) => c.x >= 300 && c.x < 420)?.str || '';
        rows.push({ date: isoFromFr(d, m, y), heure: '', plate, product: 'Péage', litres: 0, ht, ttc, ref, uid: `${ref}|${region}|${km}`, station: region });
        controle.peage.lu = r2(controle.peage.lu + ttc);
      }
    }
  }
  return { rows, controle };
}

// ---------- Nieves : feuille Excel (colonnes en espagnol) ----------
const NIEVES = { ref: /^albaran/, date: /^fecha/, product: /^producto/, litres: /^litros/, ht: /^bi$/, ttc: /^imp iva$/, plate: /^matricula/ };
/** Reconnaît l'en-tête Nieves (Albarán / Fecha / Matrícula / BI…) ; renvoie null si ce n'est pas ce format. */
export function nievesColumns(headerRow) {
  const head = headerRow.map(norm); const col = {};
  for (const [k, re] of Object.entries(NIEVES)) { const i = head.findIndex((h) => re.test(h)); if (i < 0) return null; col[k] = i; }
  return col;
}

export function parseNieves(table, col) {
  const rows = [];
  table.slice(1).forEach((r, i) => {
    if (!r.some((c) => String(c ?? '').trim())) return;
    const raw = r[col.date] instanceof Date ? r[col.date].toISOString() : String(r[col.date] ?? '');
    const iso = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/); const fr = raw.match(DATE_FR);
    const ref = String(r[col.ref] ?? '').trim();
    const date = iso?.[1] || (fr ? isoFromFr(fr[1], fr[2], fr[3]) : '');
    if (!date && !String(r[col.plate] ?? '').trim()) return; // note ou total posé sous le tableau : ce n'est pas une transaction
    rows.push({ ligne: i + 2, date, heure: iso?.[2] || '', plate: String(r[col.plate] ?? '').trim(), product: String(r[col.product] ?? '').trim(),
      litres: num(r[col.litres]), ht: r2(num(r[col.ht])), ttc: r2(num(r[col.ttc])), ref, uid: ref, station: '' });
  });
  return { rows, controle: null };
}
