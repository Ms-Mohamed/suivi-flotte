// Pages du menu « Dossier » : frais, km camion / km client, chiffre d'affaires, historique, facture regroupée, déplacements, gasoil de la période, documents.
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Receipt } from 'lucide-react';
import { download } from '../api.js';
import { useApp } from '../App.jsx';
import { useToast } from '../components.jsx';
import { RefSelect, REFS, Pill } from '../crud.jsx';
import { n2, fmtDate, L, mny } from '../format.js';
import { ReportPage, neg } from './common.jsx';
import { FactureDepuisMissions } from './Commercial.jsx';
import { DOSSIER_DOCS, FRAIS_LABEL } from './DossierParts.jsx';
import { SubTabs } from './shared.jsx';

const Ref = ({ id, children }) => <Link className="row-link" to={`/dossier/${id}`}><strong>{children}</strong></Link>;
const DOC_LABEL = Object.fromEntries(DOSSIER_DOCS);

/** Frais par expédition (parking, téléphone, MA, CMR, triptyque, autres) de tous les dossiers. */
export function DossierFrais() {
  const rows = (d) => d.items.flatMap((m) => (m.fraisDossier || []).map((f, i) => ({ id: `${m._id}-${i}`, missionId: m._id, ref: m.ref, client: m.client?.nom, date: f.date || m.dateMission, ...f })));
  return (
    <ReportPage title={L('Costs per shipment', 'Frais par expédition')} subtitle={L('Parking, telephone, MA, CMR, tryptic and others — add them in each dossier (Edit › Costs)', 'Parking, téléphone, MA, CMR, triptyque et autres — saisis dans chaque dossier (Modifier › Frais)')}
      endpoint="/missions" extraParams={{ limit: 2000 }} dateFrom rows={rows} dossierOf={(r) => r.missionId}
      kpis={(d) => { const r = rows(d); const by = (c) => mny(r.filter((x) => x.categorie === c).reduce((s, x) => s + x.montant, 0)); return [{ label: 'Total', value: mny(r.reduce((s, x) => s + x.montant, 0)) }, { label: 'Parking', value: by('parking') }, { label: L('Telephone', 'Téléphone'), value: by('telephone') }, { label: 'MA / CMR / ' + L('Tryptic', 'Triptyque'), value: mny(['ma', 'cmr', 'tryptique'].reduce((s, c) => s + r.filter((x) => x.categorie === c).reduce((a, x) => a + x.montant, 0), 0)) }]; }}
      columns={[{ label: L('Dossier', 'Dossier'), render: (r) => <Ref id={r.missionId}>{r.ref}</Ref>, print: (r) => r.ref }, { label: 'Client', key: 'client' }, { label: 'Date', render: (r) => fmtDate(r.date) }, { label: L('Cost', 'Frais'), render: (r) => FRAIS_LABEL[r.categorie] || r.categorie }, { label: 'Note', key: 'note' }, { label: L('Amount', 'Montant'), align: 'r', render: (r) => mny(r.montant) }]}
      emptyText={L('No shipment cost in this period.', 'Aucun frais sur cette période.')} />
  );
}

/** Trajets : km camion / km client, ou avances et dépenses (déplacement). */
export function DossierTrajets({ mode = 'km' }) {
  const km = mode === 'km';
  return (
    <ReportPage title={km ? L('Truck km / client km', 'km camion / km client') : L('Deplacement — trips', 'Déplacement — trajets')} subtitle={km ? L('Kilometres driven by the truck vs kilometres billed to the client, per trip', 'Kilomètres roulés par le camion et kilomètres facturés au client, par trajet') : L('Each trip from point A to point B with the advance given to the driver and his expenses', 'Chaque trajet du point A au point B avec l’avance remise au chauffeur et ses dépenses')}
      endpoint="/dossiers/trajets" dateFrom dossierOf={(r) => r.dossierId} filters={[{ key: 'truck', label: L('Truck', 'Camion'), type: 'ref', ref: 'trucks' }, { key: 'chauffeur', label: L('Driver', 'Chauffeur'), type: 'ref', ref: 'chauffeurs' }]}
      kpis={(d) => (km ? [{ label: 'km camion', value: n2(d.totals?.kmCamion) }, { label: 'km client', value: n2(d.totals?.kmClient) }, { label: L('Gap', 'Écart'), value: n2(d.totals?.ecart), tone: d.totals?.ecart > 0 ? 'neg' : '' }]
        : [{ label: L('Trips', 'Trajets'), value: d.total }, { label: L('Advances', 'Avances'), value: mny(d.totals?.avance) }, { label: L('Driver expenses', 'Dépenses chauffeurs'), value: mny(d.totals?.depenses) }, { label: L('Balance', 'Solde'), value: mny((d.totals?.avance || 0) - (d.totals?.depenses || 0)) }])}
      columns={[{ label: L('Dossier', 'Dossier'), render: (r) => <Ref id={r.dossierId}>{r.ref}</Ref>, print: (r) => r.ref }, { label: L('Trip', 'Trajet'), render: (r) => `${r.depart || '?'} → ${r.arrivee || '?'}` }, { label: 'Date', render: (r) => fmtDate(r.dateDepart) },
        { label: L('Truck', 'Camion'), render: (r) => r.truck?.immatriculation || '—' }, { label: L('Driver', 'Chauffeur'), render: (r) => r.chauffeur?.nom || '—' },
        ...(km ? [{ label: 'km camion', align: 'r', render: (r) => n2(r.kmCamion) }, { label: 'km client', align: 'r', render: (r) => n2(r.kmClient) }, { label: L('Gap', 'Écart'), align: 'r', render: (r) => <span className={r.ecart > 0 ? 'neg' : ''}>{n2(r.ecart)}</span>, print: (r) => n2(r.ecart) }]
          : [{ label: L('Advance', 'Avance'), align: 'r', render: (r) => mny(r.avance) }, { label: L('Expenses', 'Dépenses'), align: 'r', render: (r) => mny(r.depenses) }, { label: L('Balance', 'Solde'), align: 'r', render: (r) => mny(r.avance - r.depenses) }])]}
      emptyText={L('No trip in this period. Add trips in the dossier form.', 'Aucun trajet sur la période. Ajoutez les trajets dans le formulaire du dossier.')} />
  );
}

const GROUPS = [['dossier', L('Per dossier', 'Par dossier')], ['week', L('Per week', 'Par semaine')], ['month', L('Per month', 'Par mois')], ['truck', L('Per truck', 'Par camion')], ['client', L('Per client', 'Par client')]];
/** Chiffre d'affaires par dossier / semaine / mois / camion / client. */
export function Turnover() {
  const [group, setGroup] = useState('dossier');
  return (
    <ReportPage key={group} title={L('Turnover', "Chiffre d'affaires")} subtitle={L('Turnover, costs and margin of dossiers (drafts and cancelled excluded)', 'Chiffre, coûts et marge des dossiers (hors brouillons et annulés)')}
      endpoint="/reports/turnover" extraParams={{ group }} dateFrom dossierOf={(r) => r.dossierId} tabs={<SubTabs value={group} onChange={setGroup} items={GROUPS} />}
      kpis={(d) => [{ label: L('Dossiers', 'Dossiers'), value: d.totals?.n ?? 0 }, { label: L('Turnover excl. VAT', 'Chiffre HT'), value: mny(d.totals?.ca) }, { label: L('Costs', 'Coûts'), value: mny(d.totals?.couts) }, { label: L('Margin', 'Marge'), value: mny(d.totals?.marge), tone: neg(d.totals?.marge) }]}
      columns={[{ label: GROUPS.find(([g]) => g === group)[1], key: 'label' }, { label: L('Dossiers', 'Dossiers'), align: 'r', key: 'n' }, { label: L('Turnover', 'Chiffre HT'), align: 'r', render: (r) => mny(r.ca) }, { label: L('Costs', 'Coûts'), align: 'r', render: (r) => mny(r.couts) }, { label: L('Margin', 'Marge'), align: 'r', render: (r) => <span className={neg(r.marge)}>{mny(r.marge)}</span>, print: (r) => mny(r.marge) }, { label: '%', align: 'r', render: (r) => `${n2(r.margePct)} %` }]}
      totalRow={(d) => ['Total', d.totals?.n, mny(d.totals?.ca), mny(d.totals?.couts), mny(d.totals?.marge), '']} />
  );
}

/** Historique : toutes les modifications des dossiers. */
export function DossierHistorique() {
  return (
    <ReportPage title={L('Dossier history', 'Historique des dossiers')} subtitle={L('Who created or changed which dossier, and when', 'Qui a créé ou modifié quel dossier, et quand')} endpoint="/dossiers/historique" dateFrom dossierOf={(r) => r.missionId}
      columns={[{ label: L('When', 'Quand'), render: (r) => new Date(r.at).toLocaleString() }, { label: L('Dossier', 'Dossier'), render: (r) => <Ref id={r.missionId}>{r.ref}</Ref>, print: (r) => r.ref }, { label: 'Client', key: 'client' }, { label: L('Who', 'Qui'), key: 'par' }, { label: L('Action', 'Action'), key: 'action' }, { label: L('Details', 'Détails'), key: 'details' }]}
      emptyText={L('No change in this period.', 'Aucune modification sur cette période.')} />
  );
}

/** Regrouper plusieurs dossiers d'un client dans une seule facture. */
export function DossierCombine() {
  const { user } = useApp();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const canWrite = user.role === 'admin' || user.role === 'saisie';
  return (
    <div className="page" translate="no">
      <div className="page-head"><div><h1>{L('Combine dossiers into one invoice', 'Regrouper des dossiers dans une facture')}</h1><p className="muted">{L('Choose a client, tick 2 or more finished dossiers: one draft invoice is created with one line per dossier.', 'Choisissez un client, cochez 2 dossiers terminés ou plus : un brouillon de facture est créé avec une ligne par dossier.')}</p></div></div>
      <div className="card soon-card">
        <Receipt size={28} />
        <p>{L('Only finished dossiers not yet invoiced can be selected.', 'Seuls les dossiers terminés et non facturés peuvent être choisis.')}</p>
        {canWrite ? <button className="btn primary" onClick={() => setOpen(true)}><Receipt size={16} />{L('Choose the dossiers', 'Choisir les dossiers')}</button> : <p className="muted">{L('Read-only account.', 'Compte en lecture seule.')}</p>}
      </div>
      {open && <FactureDepuisMissions onClose={() => setOpen(false)} onDone={() => { setOpen(false); nav('/factures'); }} />}
    </div>
  );
}

/** Rattacher le gasoil / péage / AdBlue d'une période à un dossier : choisir le dossier puis ouvrir sa fiche. */
export function DossierGasoil() {
  const nav = useNavigate();
  const [id, setId] = useState('');
  return (
    <div className="page" translate="no">
      <div className="page-head"><div><h1>{L('Link a period of diesel to a dossier', 'Rattacher une période de gasoil à un dossier')}</h1><p className="muted">{L('Diesel, toll and AdBlue entered for the trip trucks between departure and arrival are suggested; you confirm which ones belong to the dossier.', "Le gasoil, les péages et l'AdBlue saisis pour les camions des trajets entre départ et arrivée sont proposés ; vous confirmez ceux qui concernent le dossier.")}</p></div></div>
      <div className="card" style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap' }}>
        <label className="field" style={{ minWidth: 280 }}><span>{L('Dossier', 'Dossier')}</span><RefSelect url="/missions?limit=1000" label={(m) => `${m.ref} — ${m.client?.nom || ''}`} value={id} onChange={setId} /></label>
        <button className="btn primary" disabled={!id} onClick={() => nav(`/dossier/${id}`, { state: { tab: 'gasoil' } })}>{L('Open the dossier', 'Ouvrir le dossier')}</button>
      </div>
    </div>
  );
}

/** Tous les documents des dossiers (triptyque, CMR, packing list, factures, BL, BAD). */
export function DossierDocuments() {
  const toast = useToast();
  return (
    <ReportPage title={L('Dossier documents', 'Documents des dossiers')} subtitle={L('Tryptic, CMR, packing list, invoices, BL, BAD — add them from each dossier (Documents tab)', 'Triptyque, CMR, packing list, factures, BL, BAD — ajoutés depuis chaque dossier (onglet Documents)')}
      endpoint="/dossiers/documents" dossierOf={(r) => r.missionId} filters={[{ key: 'type', label: L('Type', 'Type'), options: DOSSIER_DOCS }]}
      kpis={(d) => [{ label: L('Documents', 'Documents'), value: d.total }]}
      columns={[{ label: L('Dossier', 'Dossier'), render: (r) => <Ref id={r.missionId}>{r.ref}</Ref>, print: (r) => r.ref }, { label: 'Client', key: 'client' }, { label: L('Type', 'Type'), render: (r) => <Pill>{DOC_LABEL[r.type] || r.type}</Pill>, print: (r) => DOC_LABEL[r.type] || r.type },
        { label: L('File', 'Fichier'), render: (r) => <button className="row-link" onClick={() => download(`/missions/${r.missionId}/documents/${r._id}`, r.nom).catch((e) => toast(e.message, 'err'))}>{r.nom}</button>, print: (r) => r.nom }, { label: L('Added', 'Ajouté'), render: (r) => fmtDate(String(r.at || '').slice(0, 10)) }]}
      emptyText={L('No document yet. Open a dossier and use its Documents tab.', 'Aucun document. Ouvrez un dossier et utilisez son onglet Documents.')} />
  );
}

/** Déplacement — vue par chauffeur et par dossier (avances, dépenses, solde). */
export function DeplacementOverview() {
  const [view, setView] = useState('chauffeur');
  const by = view === 'chauffeur';
  return (
    <ReportPage key={view} title={L('Deplacement — overview', 'Déplacement — vue d’ensemble')} subtitle={L('Advances given to drivers and their trip expenses', 'Avances remises aux chauffeurs et leurs dépenses de trajet')} endpoint="/deplacements" dateFrom dossierOf={(r) => (by ? null : r.key)}
      tabs={<SubTabs value={view} onChange={setView} items={[['chauffeur', L('Per driver', 'Par chauffeur')], ['dossier', L('Per dossier', 'Par dossier')]]} />}
      rows={(d) => (by ? d.parChauffeur : d.parDossier)}
      kpis={(d) => [{ label: L('Advances', 'Avances'), value: mny(d.totals?.avance) }, { label: L('Expenses', 'Dépenses'), value: mny(d.totals?.depenses) }, { label: L('Balance to justify', 'Solde à justifier'), value: mny(d.totals?.solde), tone: d.totals?.solde > 0 ? 'neg' : '' }, { label: 'km', value: n2(d.totals?.km) }]}
      columns={[by ? { label: L('Driver', 'Chauffeur'), key: 'nom' } : { label: L('Dossier', 'Dossier'), render: (r) => <Ref id={r.key}>{r.ref}</Ref>, print: (r) => r.ref }, ...(by ? [] : [{ label: 'Client', key: 'client' }]),
        { label: L('Trips', 'Trajets'), align: 'r', key: 'trajets' }, { label: 'km', align: 'r', render: (r) => n2(r.km) }, { label: L('Advance', 'Avance'), align: 'r', render: (r) => mny(r.avance) }, { label: L('Expenses', 'Dépenses'), align: 'r', render: (r) => mny(r.depenses) }, { label: L('Balance', 'Solde'), align: 'r', render: (r) => <span className={r.solde > 0 ? 'neg' : ''}>{mny(r.solde)}</span>, print: (r) => mny(r.solde) }]}
      emptyText={L('No trip with advance or expenses in this period.', 'Aucun trajet avec avance ou dépenses sur la période.')} />
  );
}
