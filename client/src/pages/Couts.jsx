// Coûts : « trucks › all costs » (par camion et par type), « Administration › all costs » (bureau, camions, expéditions, déplacements, salaires)
// et import des factures carburant Nieves / Shell / AS24.
import React, { useState } from 'react';
import { Upload, CheckCircle2 } from 'lucide-react';
import { upload } from '../api.js';
import { useApp } from '../App.jsx';
import { Empty, Kpi, Spinner, useToast } from '../components.jsx';
import { Pill } from '../crud.jsx';
import { n2, fmtDate, todayStr, L, mny } from '../format.js';
import { ReportPage } from './common.jsx';
import { tooBig } from './shared.jsx';

export const TRUCK_CATS = [['maintenance', 'Maintenance'], ['pneus', L('Tyres', 'Pneus')], ['diesel', 'Diesel'], ['adblue', 'AdBlue'], ['peage', L('Tolls', 'Péages')], ['insurance', L('Insurance', 'Assurance')], ['lease', L('Lease', 'Leasing')], ['deprication', L('Depreciation', 'Amortissement')]];
const CAT_LABEL = Object.fromEntries(TRUCK_CATS);
const year = () => todayStr().slice(0, 4);
const monthFilters = [{ key: 'from', label: L('From month', 'Du mois'), type: 'month', default: `${year()}-01` }, { key: 'to', label: L('To month', 'Au mois'), type: 'month', default: todayStr().slice(0, 7) }];

/** Coûts par camion : toutes les catégories, ou une seule (pneus, AdBlue, péages, assurance, leasing, amortissement). */
export function TruckCosts({ cat }) {
  const cols = cat ? [[cat, CAT_LABEL[cat]]] : TRUCK_CATS;
  const rows = (d) => (cat ? d.items.filter((r) => r.byCat[cat]) : d.items.filter((r) => r.total));
  return (
    <ReportPage key={cat || 'all'} title={cat ? `${L('Truck costs', 'Coûts camions')} — ${CAT_LABEL[cat]}` : L('Trucks — all costs', 'Camions — tous les coûts')}
      subtitle={L('Monthly sheet amounts + dated entries + expenses linked to the truck', 'Montants des fiches mensuelles + opérations datées + dépenses rattachées au camion')}
      endpoint="/couts/camions" filters={monthFilters} rows={rows}
      kpis={(d) => (cat ? [{ label: CAT_LABEL[cat], value: mny(d.totals?.[cat]) }, { label: L('Trucks', 'Camions'), value: rows(d).length }]
        : [{ label: 'Total', value: mny(d.totals?.total) }, ...TRUCK_CATS.slice(0, 5).map(([k, l]) => ({ label: l, value: mny(d.totals?.[k]) }))])}
      columns={[{ label: L('Truck', 'Camion'), render: (r) => <strong>{r.immatriculation}</strong>, print: (r) => r.immatriculation }, ...cols.map(([k, l]) => ({ label: l, align: 'r', render: (r) => mny(r.byCat[k]) })), ...(cat ? [] : [{ label: 'Total', align: 'r', render: (r) => <strong>{mny(r.total)}</strong>, print: (r) => mny(r.total) }])]}
      totalRow={(d) => ['Total', ...cols.map(([k]) => mny(d.totals?.[k])), ...(cat ? [] : [mny(d.totals?.total)])]}
      emptyText={L('No cost in this period.', 'Aucun coût sur cette période.')} />
  );
}

export const GLOBAL_CATS = [['office', L('Office', 'Bureau')], ['trucks', L('Trucks', 'Camions')], ['shipments', L('Shipments', 'Expéditions')], ['deplacement', L('Deplacement', 'Déplacement')], ['salary', L('Salary', 'Salaires')]];
const GLOBAL_LABEL = Object.fromEntries(GLOBAL_CATS);
const GLOBAL_HELP = {
  office: L('Expenses not linked to a truck', 'Dépenses non rattachées à un camion'), trucks: L('All truck costs of the months covered', 'Tous les coûts camions des mois couverts'),
  shipments: L('Dossier costs: subcontractor, charges, shipment costs', 'Coûts des dossiers : sous-traitant, charges, frais d’expédition'), deplacement: L('Driver expenses on trips', 'Dépenses des chauffeurs sur les trajets'), salary: L('Gross salary of validated payslips', 'Brut des bulletins validés'),
};
/** Administration › all costs : synthèse, ou détail d'une catégorie. */
export function GlobalCosts({ cat }) {
  const rows = (d) => (cat ? d.lignes[cat] : GLOBAL_CATS.map(([k, l]) => ({ id: k, libelle: l, aide: GLOBAL_HELP[k], montant: d.totals[k] })));
  return (
    <ReportPage key={cat || 'all'} title={cat ? `${L('Costs', 'Coûts')} — ${GLOBAL_LABEL[cat]}` : L('All costs', 'Tous les coûts')} subtitle={cat ? GLOBAL_HELP[cat] : L('Office, trucks, shipments, deplacement and salary in one place', 'Bureau, camions, expéditions, déplacements et salaires au même endroit')}
      endpoint="/couts/global" dateFrom rows={rows}
      kpis={(d) => (cat ? [{ label: GLOBAL_LABEL[cat], value: mny(d.totals[cat]) }, { label: L('Lines', 'Lignes'), value: d.lignes[cat].length }] : [{ label: 'Total', value: mny(d.totals.total) }, ...GLOBAL_CATS.map(([k, l]) => ({ label: l, value: mny(d.totals[k]) }))])}
      columns={cat ? [{ label: 'Date', render: (r) => (r.date && r.date.length === 10 ? fmtDate(r.date) : r.date || '') }, { label: L('Label', 'Libellé'), key: 'libelle' }, ...(cat === 'office' ? [{ label: L('Category', 'Catégorie'), key: 'categorie' }] : []), { label: L('Amount', 'Montant'), align: 'r', render: (r) => mny(r.montant) }]
        : [{ label: L('Category', 'Catégorie'), render: (r) => <strong>{r.libelle}</strong>, print: (r) => r.libelle }, { label: '', render: (r) => <span className="muted">{r.aide}</span>, print: (r) => r.aide }, { label: L('Amount', 'Montant'), align: 'r', render: (r) => mny(r.montant) }]}
      totalRow={(d) => (cat ? ['', 'Total', ...(cat === 'office' ? [''] : []), mny(d.totals[cat])] : ['Total', '', mny(d.totals.total)])}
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
          {error && <p className="small" style={{ color: 'var(--neg, #b00020)' }}>{error}</p>}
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
                <td>{r.ok && r.fusion ? <Pill tone="info" title={r.info}>{L('Completes driver fill-up', 'Complète le plein du chauffeur')}</Pill> : r.ok ? <Pill tone="pos">OK</Pill> : <Pill tone={r.doublon ? '' : 'neg'}>{r.erreur}</Pill>}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
