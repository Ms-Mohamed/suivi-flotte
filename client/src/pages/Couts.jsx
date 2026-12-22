// Coûts : « trucks › all costs » (par camion et par type), « Administration › all costs » (tous les coûts du projet)
// et import des factures carburant Nieves / Shell / AS24.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload, CheckCircle2 } from 'lucide-react';
import { upload } from '../api.js';
import { tr } from '../i18n/index.js';
import { useApp } from '../App.jsx';
import { Empty, Kpi, Spinner, useToast } from '../components.jsx';
import { Pill } from '../crud.jsx';
import { n2, fmtDate, todayStr, L, mny } from '../format.js';
import { ReportPage } from './common.jsx';
import { tooBig } from './shared.jsx';

export const TRUCK_CATS = [['maintenance', 'Maintenance'], ['pneus', L('Tyres', 'Pneus')], ['diesel', 'Diesel'], ['adblue', 'AdBlue'], ['peage', L('Tolls', 'Péages')], ['insurance', L('Insurance', 'Assurance')], ['lease', L('Lease', 'Leasing')], ['deprication', L('Depreciation', 'Amortissement')], ['other', L('Other', 'Autres')]];
const CAT_LABEL = Object.fromEntries(TRUCK_CATS);
const year = () => todayStr().slice(0, 4);
const monthFilters = [{ key: 'from', label: L('From month', 'Du mois'), type: 'month', default: `${year()}-01` }, { key: 'to', label: L('To month', 'Au mois'), type: 'month', default: todayStr().slice(0, 7) }];

/** Coûts par camion : toutes les catégories, ou une seule (pneus, AdBlue, péages, assurance, leasing, amortissement). */
export function TruckCosts({ cat }) {
  const cols = cat ? [[cat, CAT_LABEL[cat]]] : TRUCK_CATS;
  const rows = (d) => (cat ? d.items.filter((r) => r.byCat[cat]) : d.items.filter((r) => r.total));
  return (
    <ReportPage key={cat || 'all'} title={cat ? `${L('Truck costs', 'Coûts camions')} — ${CAT_LABEL[cat]}` : L('Trucks — all costs', 'Camions — tous les coûts')}
      subtitle={L('Monthly sheets + dated entries + expenses and breakdowns of the truck. Other = tax, GPS, road costs, salaries on the sheet…', 'Fiches mensuelles + opérations datées + dépenses et pannes du camion. Autres = taxe, GPS, frais de route, salaires de la fiche…')}
      endpoint="/couts/camions" filters={monthFilters} rows={rows}
      kpis={(d) => (cat ? [{ label: CAT_LABEL[cat], value: mny(d.totals?.[cat]) }, { label: L('Trucks', 'Camions'), value: rows(d).length }]
        : [{ label: 'Total', value: mny(d.totals?.total) }, ...TRUCK_CATS.filter(([k]) => k !== 'adblue').slice(0, 4).map(([k, l]) => ({ label: l, value: mny(d.totals?.[k]) }))])}
      columns={[{ label: L('Truck', 'Camion'), render: (r) => <strong>{r.immatriculation}</strong>, print: (r) => r.immatriculation }, ...cols.map(([k, l]) => ({ label: l, align: 'r', render: (r) => mny(r.byCat[k]) })), ...(cat ? [] : [{ label: 'Total', align: 'r', render: (r) => <strong>{mny(r.total)}</strong>, print: (r) => mny(r.total) }])]}
      totalRow={(d) => ['Total', ...cols.map(([k]) => mny(d.totals?.[k])), ...(cat ? [] : [mny(d.totals?.total)])]}
      emptyText={L('No cost in this period.', 'Aucun coût sur cette période.')} />
  );
}

export const GLOBAL_CATS = [['maintenance', 'Maintenance'], ['pneus', L('Tyres', 'Pneus')], ['carburant', L('Fuel & AdBlue', 'Gasoil & AdBlue')], ['peage', L('Tolls', 'Péages')], ['trucks', L('Other truck costs', 'Autres coûts camions')],
  ['deplacement', L('Driver expenses', 'Dépenses chauffeurs')], ['salary', L('Salaries & driver days', 'Salaires & jours chauffeurs')], ['shipments', L('Shipments', 'Expéditions')], ['achats', L('Purchases', 'Achats')], ['office', L('Office', 'Bureau')]];
const GLOBAL_LABEL = { ...Object.fromEntries(GLOBAL_CATS), lignes: L('every line', 'toutes les lignes') };
const GLOBAL_HELP = {
  maintenance: L('Maintenance entries, breakdowns with a cost, repair expenses', 'Interventions, pannes chiffrées, dépenses de réparation'), pneus: L('Tyres from Maintenance and Expenses', 'Pneus saisis dans Entretien et Dépenses'),
  carburant: L('Fill-ups, imported fuel statements, validated driver fill-ups', 'Pleins, relevés importés, pleins validés des chauffeurs'), peage: L('Tolls imported or entered by hand', 'Péages importés ou saisis'),
  trucks: L('Insurance, lease, tax, GPS, depreciation and other truck costs', 'Assurance, leasing, taxe, GPS, amortissement et autres coûts des camions'), deplacement: L('What drivers spent on the road (validated)', 'Ce que les chauffeurs ont dépensé en route (validé)'),
  salary: L('Payslips + driver days not yet on a payslip', 'Bulletins + jours chauffeurs pas encore sur un bulletin'), shipments: L('Subcontractors and dossier costs (parking, CMR, MA…)', 'Sous-traitants et frais de dossier (parking, CMR, MA…)'),
  achats: L('Supplier purchases excl. VAT (fuel statements are under Fuel)', 'Achats fournisseurs HT (relevés carburant comptés dans Gasoil)'), office: L('Expenses without a truck, TMSA, manual cash payments (not bank deposits or advances)', 'Dépenses sans camion, TMSA, sorties de caisse manuelles (hors dépôts en banque et avances)'),
  lignes: L('Every cost of the project, line by line', 'Chaque coût du projet, ligne par ligne'),
};
/** Page où corriger une ligne, selon son origine. */
const ORIGINES = { maintenance: ['/maintenance', 'Maintenance'], gasoil: ['/gasoil', L('Fuel', 'Gasoil')], operation: ['/operations', L('Operations', 'Opérations')], fiche: ['/camions', L('Monthly truck sheet', 'Fiche mensuelle')], depense: ['/depenses', L('Expenses', 'Dépenses')], dossier: ['', 'Dossier'],
  chauffeur: ['/application-chauffeurs', L('Driver app', 'Application chauffeur')], paie: ['/rh/paie', L('Payroll', 'Paie')], jours: ['/application-chauffeurs', L('Driver days', 'Jours chauffeur')], achat: ['/achats', L('Purchases', 'Achats')], panne: ['/pannes', L('Breakdowns', 'Pannes')], tmsa: ['/tmsa', 'TMSA'], caisse: ['/caisse', L('Cash book', 'Caisse')] };
const Origine = ({ r }) => { const [to, label] = ORIGINES[r.source] || ['', r.source]; return <Link to={r.dossierId ? `/dossier/${r.dossierId}` : to}>{label}</Link>; };
const dateCout = (r) => (r.date.length === 10 ? fmtDate(r.date) : `${r.date.slice(5)}/${r.date.slice(0, 4)}`);
const LIGNES_COLS = [{ label: 'Date', render: dateCout }, { label: L('Label', 'Libellé'), key: 'libelle' }, { label: L('Detail', 'Détail'), key: 'detail' }, { label: L('Entered in', 'Saisi dans'), render: (r) => <Origine r={r} />, print: (r) => ORIGINES[r.source]?.[1] || '' }];
const MONTANT_COL = { label: L('Amount', 'Montant'), align: 'r', render: (r) => mny(r.montant) };

/** Ce qui manque encore dans les totaux : saisies des chauffeurs à valider, mois sans paie. */
function Manques({ d }) {
  const mois = d.moisSansPaie || [];
  if (!d.attente?.nb && !mois.length) return null;
  return (
    <div className="card" style={{ padding: '12px 16px', marginBottom: 14, display: 'grid', gap: 6 }}>
      <strong>{L('Not in these totals yet', 'Pas encore dans ces totaux')}</strong>
      {d.attente?.nb > 0 && <span><Link to="/application-chauffeurs">{L(`${d.attente.nb} driver entries to validate`, `${d.attente.nb} saisies chauffeurs à valider`)}</Link> — {mny(d.attente.montant)}</span>}
      {mois.length > 0 && <span><Link to="/rh/paie">{L('Payroll not generated', 'Paie non générée')}</Link> — {mois.map((m) => `${m.slice(5)}/${m.slice(0, 4)}`).join(', ')} : {L('monthly salaries of these months are missing.', 'il manque les salaires mensuels de ces mois.')}</span>}
    </div>
  );
}

/** Administration › all costs : synthèse, toutes les lignes (cat « lignes »), ou détail d'une catégorie. */
export function GlobalCosts({ cat }) {
  const tout = cat === 'lignes';
  const lignes = (d) => (tout ? GLOBAL_CATS.flatMap(([k]) => d.lignes[k] || []).sort((a, b) => b.date.localeCompare(a.date)) : d.lignes[cat]) || [];
  const total = (d) => (tout ? d.totals.total : d.totals[cat]) || 0;
  const rows = (d) => (!d.totals ? [] : cat ? lignes(d) : GLOBAL_CATS.map(([k, l]) => ({ id: k, libelle: l, aide: GLOBAL_HELP[k], nb: d.lignes[k].length, montant: d.totals[k] })));
  return (
    <ReportPage key={cat || 'all'} title={cat ? `${L('Costs', 'Coûts')} — ${GLOBAL_LABEL[cat]}` : L('All costs', 'Tous les coûts')} subtitle={cat ? GLOBAL_HELP[cat] : L('Every cost of the project in one place, each counted once. Click a category to see its lines.', 'Tous les coûts du projet au même endroit, chacun compté une fois. Cliquez sur une catégorie pour voir ses lignes.')}
      endpoint="/couts/global" dateFrom rows={rows} notice={(d) => <Manques d={d} />}
      kpis={(d) => (!d.totals ? [] : cat ? [{ label: tout ? 'Total' : GLOBAL_LABEL[cat], value: mny(total(d)) }, { label: L('Lines', 'Lignes'), value: lignes(d).length }]
        : [{ label: 'Total', value: mny(d.totals.total) }, ...['maintenance', 'carburant', 'deplacement', 'salary', 'achats'].map((k) => ({ label: GLOBAL_LABEL[k], value: mny(d.totals[k]) }))])}
      columns={cat ? [...LIGNES_COLS, ...(tout ? [{ label: L('Category', 'Catégorie'), render: (r) => GLOBAL_LABEL[r.categorie] }] : []), MONTANT_COL]
        : [{ label: L('Category', 'Catégorie'), render: (r) => <Link to={`/tous-les-couts/${r.id}`}><strong>{r.libelle}</strong></Link>, print: (r) => r.libelle }, { label: L('What it contains', 'Contenu'), render: (r) => <span className="muted">{r.aide}</span>, print: (r) => r.aide }, { label: L('Lines', 'Lignes'), align: 'r', key: 'nb' }, MONTANT_COL]}
      totalRow={(d) => (cat ? ['Total', '', '', '', ...(tout ? [''] : []), mny(total(d))] : ['Total', '', rows(d).reduce((s, r) => s + r.nb, 0), mny(d.totals?.total)])}
      emptyText={L('No cost in this period.', 'Aucun coût sur cette période.')} />
  );
}

const SUPPLIERS = [['auto', L('Auto-detect', 'Détection auto')], ['nieves', 'Nieves'], ['shell', 'Shell'], ['as24', 'AS24']];
const FUEL_CAT = { diesel: 'Diesel', adblue: 'AdBlue', peage: L('Toll', 'Péage') };
const BASES = [['ht', L('Excl. VAT', 'Hors TVA')], ['ttc', L('Incl. VAT', 'TVA comprise')]];
const MAX_FILES = 6;
const dossierCell = (r) => (!r.ok ? '' : r.dossier ? <strong>{r.dossier}</strong>
  : r.dossierEtat === 'ambigu' ? <Pill tone="neg" title={(r.dossierRefs || []).join(', ')}>{L('Several dossiers', 'Plusieurs dossiers')}</Pill>
  : r.dossierEtat === 'facture' ? <Pill title={L('Dossier already invoiced: cost not added', 'Dossier déjà facturé : coût non ajouté')}>{L('Invoiced dossier', 'Dossier facturé')}</Pill>
  : <span className="muted">{L('No dossier that day', 'Aucun dossier ce jour')}</span>);

/** Import quotidien des relevés carburant / péage : PDF AS24, Excel Nieves, CSV. Aperçu fichier par fichier, puis validation (lignes déjà importées ignorées, coûts rattachés aux dossiers). */
export function FuelInvoices() {
  const { user } = useApp();
  const toast = useToast();
  const [supplier, setSupplier] = useState('auto'); const [base, setBase] = useState('ht');
  const [items, setItems] = useState([]); const [busy, setBusy] = useState(false);
  const canWrite = user.role === 'admin' || user.role === 'saisie';
  const query = (kind, b = base) => `/import-carburant/${kind}?fournisseur=${supplier}&base=${b}`;
  const previewAll = async (files, b = base) => {
    setBusy(true);
    const out = [];
    for (const file of files) {
      try { out.push({ file, preview: await upload(query('apercu', b), file) }); } catch (e) { out.push({ file, error: e.message }); }
    }
    setItems(out); setBusy(false);
  };
  const choose = () => {
    const input = document.createElement('input'); input.type = 'file'; input.multiple = true; input.accept = '.pdf,.csv,.txt,.xlsx';
    input.onchange = () => {
      const files = [...(input.files || [])].slice(0, MAX_FILES); if (!files.length) return;
      if (files.some((f) => f.size > 10 * 1024 * 1024)) return tooBig(toast)();
      previewAll(files);
    };
    input.click();
  };
  const changeBase = (b) => { setBase(b); if (items.length) previewAll(items.map((i) => i.file), b); };
  const ready = items.reduce((n, i) => n + (i.preview?.kpis.valides || 0), 0);
  const confirm = async () => {
    setBusy(true);
    const tot = { crees: 0, completes: 0, lies: 0, aucun: 0, ambigus: 0, factures: 0 }; const achats = [];
    try {
      for (const { file, preview } of items) {
        if (!preview?.kpis.valides) continue;
        const r = await upload(query('valider'), file);
        tot.crees += r.crees; tot.completes += r.completes || 0; if (r.achat) achats.push(r.achat.numero);
        for (const k of ['lies', 'aucun', 'ambigus', 'factures']) tot[k] += r.dossiers?.[k] || 0;
      }
      toast(L(`${tot.crees} line(s) imported, ${tot.lies} added to a dossier, ${tot.aucun + tot.ambigus + tot.factures} left without dossier`, `${tot.crees} ligne(s) importée(s), ${tot.lies} ajoutée(s) à un dossier, ${tot.aucun + tot.ambigus + tot.factures} sans dossier`) + (achats.length ? L(` — purchase ${achats.join(', ')} created in Achats`, ` — achat ${achats.join(', ')} créé dans Achats`) : ''));
      setItems([]);
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <div className="page" translate="no">
      <div className="page-head"><div><h1>{L('Daily fuel & toll import', 'Import quotidien carburant & péages')}</h1>
        <p className="muted">{L('Drop the day’s files: AS24 PDF (fuel + tolls), Nieves Excel, or a CSV. Each line is matched to its truck by plate, converted to MAD, and added to the dossier running that day. Lines already imported are skipped.', 'Déposez les fichiers du jour : PDF AS24 (carburant + péages), Excel Nieves ou CSV. Chaque ligne est rattachée à son camion par la plaque, convertie en MAD et ajoutée au dossier en cours ce jour-là. Les lignes déjà importées sont ignorées.')}</p></div></div>
      <div className="card" style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        {canWrite ? <button className="btn primary" disabled={busy} onClick={choose}><Upload size={16} />{L('Choose the files', 'Choisir les fichiers')}</button> : <span className="muted">{L('Read-only account.', 'Compte en lecture seule.')}</span>}
        <label className="small muted">{L('Supplier', 'Fournisseur')} <select value={supplier} onChange={(e) => { setSupplier(e.target.value); setItems([]); }}>{SUPPLIERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="small muted">{L('Cost booked', 'Coût enregistré')} <select value={base} onChange={(e) => changeBase(e.target.value)}>{BASES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      </div>
      {busy && <div className="center"><Spinner /></div>}
      {items.map(({ file, preview, error }) => (
        <section key={file.name} style={{ marginTop: 16 }}>
          <h2 style={{ fontSize: 16 }}>{preview ? `${preview.fournisseurNom} — ` : ''}{file.name}</h2>
          {error && <p className="small" style={{ color: 'var(--neg, #b00020)' }}>{tr(error)}</p>}
          {preview && <FilePreview preview={preview} />}
        </section>
      ))}
      {canWrite && ready > 0 && <div style={{ marginTop: 12 }}><button className="btn primary" disabled={busy} onClick={confirm}><CheckCircle2 size={16} />{L(`Import ${ready} line(s)`, `Importer ${ready} ligne(s)`)}</button></div>}
    </div>
  );
}

function FilePreview({ preview }) {
  const bad = ['carburant', 'peage'].filter((k) => preview.controle?.[k]?.attendu != null && Math.abs(preview.controle[k].lu - preview.controle[k].attendu) > 0.01);
  return (
    <>
      <section className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi label={L('Lines', 'Lignes')} value={preview.kpis.lignes} /><Kpi label={L('Ready', 'Prêtes')} value={preview.kpis.valides} tone="pos" />
        <Kpi label={L('Skipped', 'Ignorées')} value={preview.kpis.erreurs} tone={preview.kpis.erreurs ? 'neg' : ''} /><Kpi label={L('Amount (MAD)', 'Montant (MAD)')} value={mny(preview.kpis.montant)} />
      </section>
      {preview.taux && <p className="muted small">{L(`Euro amounts converted at 1 EUR = ${preview.taux} MAD (Settings).`, `Montants en euros convertis à 1 EUR = ${preview.taux} MAD (Paramètres).`)}</p>}
      {bad.length > 0 && <p className="small" style={{ color: 'var(--neg, #b00020)' }}>{L('Check: the lines read do not add up to the totals printed on the statement — a line may be missing.', 'Contrôle : les lignes lues ne totalisent pas les montants imprimés sur le relevé — une ligne manque peut-être.')}</p>}
      {preview.inconnus?.length > 0 && <p className="small" style={{ color: 'var(--neg, #b00020)' }}>{L('Unknown plates (add the truck, then re-import): ', 'Plaques inconnues (ajoutez le camion, puis réimportez) : ')}{preview.inconnus.join(', ')}</p>}
      {!preview.rows.length ? <Empty title={L('Empty file', 'Fichier vide')} /> : (
        <div className="card table-wrap" style={{ padding: 8 }}>
          <table className="tbl">
            <thead><tr><th>#</th><th>Date</th><th>{L('Plate', 'Immatriculation')}</th><th>{L('Product', 'Produit')}</th><th>{L('Type', 'Type')}</th><th className="r">{L('Litres', 'Litres')}</th><th className="r">{L('Amount (MAD)', 'Montant (MAD)')}</th><th>Dossier</th><th>{L('Status', 'État')}</th></tr></thead>
            <tbody>{preview.rows.map((r, i) => (
              <tr key={i}><td>{r.ligne}</td><td>{fmtDate(r.date)}</td><td>{r.immatriculation}</td><td>{r.produit}</td><td>{FUEL_CAT[r.categorie]}</td><td className="r num">{r.litres ? n2(r.litres) : ''}</td><td className="r num">{mny(r.montant)}</td><td>{dossierCell(r)}</td>
                <td>{r.ok && r.fusion ? <Pill tone="info" title={tr(r.info)}>{L('Completes driver fill-up', 'Complète le plein du chauffeur')}</Pill> : r.ok ? <Pill tone="pos">OK</Pill> : <Pill tone={r.doublon ? '' : 'neg'}>{tr(r.erreur)}</Pill>}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
