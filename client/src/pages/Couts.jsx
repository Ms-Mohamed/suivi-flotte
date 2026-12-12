// Coûts : « trucks › all costs » (par camion et par type), « Administration › all costs » (bureau, camions, expéditions, déplacements, salaires)
// et import des factures carburant Nieves / Shell / AS24.
import React, { useState } from 'react';
import { Upload, CheckCircle2 } from 'lucide-react';
import { upload } from '../api.js';
import { useApp } from '../App.jsx';
import { Empty, Kpi, Spinner, useToast } from '../components.jsx';
import { Pill } from '../crud.jsx';
import { n2, fmtDate, todayStr, L } from '../format.js';
import { ReportPage } from './common.jsx';
import { SubTabs, pickFile, tooBig } from './shared.jsx';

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
      kpis={(d) => (cat ? [{ label: CAT_LABEL[cat], value: n2(d.totals?.[cat]) }, { label: L('Trucks', 'Camions'), value: rows(d).length }]
        : [{ label: 'Total', value: n2(d.totals?.total) }, ...TRUCK_CATS.slice(0, 5).map(([k, l]) => ({ label: l, value: n2(d.totals?.[k]) }))])}
      columns={[{ label: L('Truck', 'Camion'), render: (r) => <strong>{r.immatriculation}</strong>, print: (r) => r.immatriculation }, ...cols.map(([k, l]) => ({ label: l, align: 'r', render: (r) => n2(r.byCat[k]) })), ...(cat ? [] : [{ label: 'Total', align: 'r', render: (r) => <strong>{n2(r.total)}</strong>, print: (r) => n2(r.total) }])]}
      totalRow={(d) => ['Total', ...cols.map(([k]) => n2(d.totals?.[k])), ...(cat ? [] : [n2(d.totals?.total)])]}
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
      kpis={(d) => (cat ? [{ label: GLOBAL_LABEL[cat], value: n2(d.totals[cat]) }, { label: L('Lines', 'Lignes'), value: d.lignes[cat].length }] : [{ label: 'Total', value: n2(d.totals.total) }, ...GLOBAL_CATS.map(([k, l]) => ({ label: l, value: n2(d.totals[k]) }))])}
      columns={cat ? [{ label: 'Date', render: (r) => (r.date && r.date.length === 10 ? fmtDate(r.date) : r.date || '') }, { label: L('Label', 'Libellé'), key: 'libelle' }, ...(cat === 'office' ? [{ label: L('Category', 'Catégorie'), key: 'categorie' }] : []), { label: L('Amount', 'Montant'), align: 'r', render: (r) => n2(r.montant) }]
        : [{ label: L('Category', 'Catégorie'), render: (r) => <strong>{r.libelle}</strong>, print: (r) => r.libelle }, { label: '', render: (r) => <span className="muted">{r.aide}</span>, print: (r) => r.aide }, { label: L('Amount', 'Montant'), align: 'r', render: (r) => n2(r.montant) }]}
      totalRow={(d) => (cat ? ['', 'Total', ...(cat === 'office' ? [''] : []), n2(d.totals[cat])] : ['Total', '', n2(d.totals.total)])}
      emptyText={L('No cost in this period.', 'Aucun coût sur cette période.')} />
  );
}

const SUPPLIERS = [['nieves', 'Nieves'], ['shell', 'Shell'], ['as24', 'AS24']];
const FUEL_CAT = { diesel: 'Diesel', adblue: 'AdBlue', peage: L('Toll', 'Péage') };
/** Import des factures carburant : aperçu ligne par ligne, puis validation (les lignes déjà importées sont ignorées). */
export function FuelInvoices() {
  const { user } = useApp();
  const toast = useToast();
  const [supplier, setSupplier] = useState('shell');
  const [file, setFile] = useState(null); const [preview, setPreview] = useState(null); const [busy, setBusy] = useState(false);
  const canWrite = user.role === 'admin' || user.role === 'saisie';
  const choose = () => pickFile('.csv,.txt,.xlsx', async (f) => {
    setBusy(true); setFile(f); setPreview(null);
    try { setPreview(await upload(`/import-carburant/apercu?fournisseur=${supplier}`, f)); } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  }, tooBig(toast));
  const confirm = async () => {
    setBusy(true);
    try { const r = await upload(`/import-carburant/valider?fournisseur=${supplier}`, file); toast(L(`${r.crees} line(s) imported, ${r.ignores} skipped`, `${r.crees} ligne(s) importée(s), ${r.ignores} ignorée(s)`)); setPreview(null); setFile(null); }
    catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <div className="page" translate="no">
      <div className="page-head"><div><h1>{L('Fuel invoices — Nieves / Shell / AS24', 'Factures carburant — Nieves / Shell / AS24')}</h1>
        <p className="muted">{L('Import the card statement (CSV or Excel). Each line is matched to a truck by its plate and booked as diesel, AdBlue or toll.', "Importez le relevé de carte (CSV ou Excel). Chaque ligne est rattachée au camion par l'immatriculation et passée en gasoil, AdBlue ou péage.")}</p></div></div>
      <SubTabs value={supplier} onChange={(s) => { setSupplier(s); setPreview(null); setFile(null); }} items={SUPPLIERS} />
      <div className="card" style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        {canWrite ? <button className="btn primary" disabled={busy} onClick={choose}><Upload size={16} />{L('Choose the file', 'Choisir le fichier')}</button> : <span className="muted">{L('Read-only account.', 'Compte en lecture seule.')}</span>}
        <span className="muted small">{L('Expected columns: date, plate (kenteken), product, litres, amount', 'Colonnes attendues : date, immatriculation (kenteken), produit, litres, montant')}</span>
      </div>
      {busy && <div className="center"><Spinner /></div>}
      {preview && (
        <>
          <section className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
            <Kpi label={L('Lines', 'Lignes')} value={preview.kpis.lignes} /><Kpi label={L('Ready', 'Prêtes')} value={preview.kpis.valides} tone="pos" />
            <Kpi label={L('Skipped', 'Ignorées')} value={preview.kpis.erreurs} tone={preview.kpis.erreurs ? 'neg' : ''} /><Kpi label={L('Amount', 'Montant')} value={n2(preview.kpis.montant)} />
          </section>
          {!preview.rows.length ? <Empty title={L('Empty file', 'Fichier vide')} /> : (
            <div className="card table-wrap" style={{ padding: 8 }}>
              <table className="tbl">
                <thead><tr><th>#</th><th>Date</th><th>{L('Plate', 'Immatriculation')}</th><th>{L('Product', 'Produit')}</th><th>{L('Type', 'Type')}</th><th className="r">{L('Litres', 'Litres')}</th><th className="r">{L('Amount', 'Montant')}</th><th>{L('Status', 'État')}</th></tr></thead>
                <tbody>{preview.rows.map((r) => (
                  <tr key={r.ligne}><td>{r.ligne}</td><td>{fmtDate(r.date)}</td><td>{r.immatriculation}</td><td>{r.produit}</td><td>{FUEL_CAT[r.categorie]}</td><td className="r num">{r.litres ? n2(r.litres) : ''}</td><td className="r num">{n2(r.montant)}</td>
                    <td>{r.ok ? <Pill tone="pos">OK</Pill> : <Pill tone={r.doublon ? '' : 'neg'}>{r.erreur}</Pill>}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
          {canWrite && preview.kpis.valides > 0 && <div style={{ marginTop: 12 }}><button className="btn primary" disabled={busy} onClick={confirm}><CheckCircle2 size={16} />{L(`Import ${preview.kpis.valides} line(s)`, `Importer ${preview.kpis.valides} ligne(s)`)}</button></div>}
        </>
      )}
    </div>
  );
}
