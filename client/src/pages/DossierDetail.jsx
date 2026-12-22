// Fiche d'un dossier : trajets et déplacement (km camion / km client, avances, dépenses — modifiables ici), frais (modifiables), gasoil-péage-AdBlue de la période, documents et historique.
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Paperclip, Download, Trash2, Save, Pencil, Receipt, Smartphone } from 'lucide-react';
import { api, download, upload } from '../api.js';
import { useApp } from '../App.jsx';
import { Empty, Kpi, Spinner, useToast } from '../components.jsx';
import { Pill, initialFrom, payloadFrom } from '../crud.jsx';
import { n2, fmtDate, L, mny } from '../format.js';
import { neg } from './common.jsx';
import { DOSSIER_DOCS, FRAIS_LABEL, TripsEditor, FraisEditor, tripsFromRow } from './DossierParts.jsx';
import { missionFields, peutFacturer, useFacturerDossier } from './Commercial.jsx';
import PairPhoneButton from './PairPhone.jsx';
import { ACCEPT_DOCS, SubTabs, pickFile, tooBig } from './shared.jsx';

const DOC_LABEL = Object.fromEntries(DOSSIER_DOCS);
const CAT_LABEL = { diesel: 'Diesel', adblue: 'AdBlue', peage: L('Toll', 'Péage') };
const fmtAt = (d) => (d ? new Date(d).toLocaleString() : '');

function Trips({ m, canPair }) {
  const list = m.trajets || [];
  if (!list.length) return <Empty title={L('No trip yet', 'Aucun trajet')}>{L('Edit the dossier to add trips from A to B.', 'Modifiez le dossier pour ajouter les trajets du point A au point B.')}</Empty>;
  const sum = (k) => list.reduce((s, t) => s + (t[k] || 0), 0);
  return (
    <div className="card table-wrap" style={{ padding: 8 }}>
      <table className="tbl">
        <thead><tr><th>{L('Trip', 'Trajet')}</th><th>{L('Dates', 'Dates')}</th><th>{L('Truck', 'Camion')}</th><th>{L('Driver', 'Chauffeur')}</th><th className="r">km camion</th><th className="r">km client</th><th className="r">{L('Gap', 'Écart')}</th><th className="r">{L('Advance', 'Avance')}</th><th className="r">{L('Driver expenses', 'Dépenses chauffeur')}</th></tr></thead>
        <tbody>{list.map((t, i) => (
          <tr key={i}><td>{t.depart || '?'} → {t.arrivee || '?'}</td><td>{fmtDate(t.dateDepart)}{t.dateArrivee ? ` → ${fmtDate(t.dateArrivee)}` : ''}</td><td>{t.truck?.immatriculation || '—'}</td><td>{t.chauffeur?.nom || '—'}{canPair && t.chauffeur?._id && !['terminee', 'annulee'].includes(m.statut) && <> <PairPhoneButton employe={String(t.chauffeur._id)} nom={t.chauffeur.nom} canWrite /></>}</td>
            <td className="r num">{n2(t.kmCamion)}</td><td className="r num">{n2(t.kmClient)}</td><td className={`r num ${neg(-(t.kmCamion - t.kmClient))}`}>{n2((t.kmCamion || 0) - (t.kmClient || 0))}</td><td className="r num">{mny(t.avance)}</td><td className="r num">{mny(t.depensesChauffeur)}</td></tr>
        ))}</tbody>
        <tfoot><tr><td colSpan={4}>Total</td><td className="r num">{n2(sum('kmCamion'))}</td><td className="r num">{n2(sum('kmClient'))}</td><td className="r num">{n2(sum('kmCamion') - sum('kmClient'))}</td><td className="r num">{mny(sum('avance'))}</td><td className="r num">{mny(sum('depensesChauffeur'))}</td></tr></tfoot>
      </table>
    </div>
  );
}

function Costs({ m }) {
  const frais = m.fraisDossier || [];
  const charges = m.charges || [];
  return (
    <div className="card table-wrap" style={{ padding: 8 }}>
      <table className="tbl">
        <thead><tr><th>{L('Cost', 'Frais')}</th><th>Note</th><th className="r">{L('Amount', 'Montant')}</th></tr></thead>
        <tbody>
          {frais.map((f, i) => <tr key={`f${i}`}><td>{FRAIS_LABEL[f.categorie] || f.categorie}</td><td>{f.note}</td><td className="r num">{mny(f.montant)}</td></tr>)}
          {charges.map((c, i) => <tr key={`c${i}`}><td>{L('Charge', 'Charge')} {c.code}</td><td>{c.note}</td><td className="r num">{mny(c.montant)}</td></tr>)}
          {m.coutsLies > 0 && <tr><td>{L('Diesel / toll / AdBlue linked', 'Gasoil / péage / AdBlue rattachés')}</td><td /><td className="r num">{mny(m.coutsLies)}</td></tr>}
          {m.type === 'soustraite' && <tr><td>{L('Subcontractor', 'Sous-traitant')}</td><td>{m.sousTraitant?.nom}</td><td className="r num">{mny(m.coutTotal - m.coutsLies - frais.reduce((s, f) => s + f.montant, 0) - charges.reduce((s, c) => s + c.montant, 0))}</td></tr>}
        </tbody>
        <tfoot><tr><td colSpan={2}>Total</td><td className="r num">{mny(m.coutTotal)}</td></tr></tfoot>
      </table>
    </div>
  );
}

function PeriodCosts({ m, canWrite, onSaved }) {
  const toast = useToast();
  const [items, setItems] = useState(null); const [sel, setSel] = useState({}); const [busy, setBusy] = useState(false);
  useEffect(() => {
    api(`/missions/${m._id}/couts-periode`).then((d) => { setItems(d.items); setSel(Object.fromEntries(d.items.filter((o) => o.lie).map((o) => [o._id, true]))); }).catch((e) => { toast(e.message, 'err'); setItems([]); });
  }, [m._id, toast]);
  if (!items) return <div className="center"><Spinner /></div>;
  if (!items.length) return <Empty title={L('Nothing found for this period', 'Rien sur cette période')}>{L('Diesel, toll and AdBlue entered for the trip trucks between the departure and arrival dates appear here.', "Le gasoil, les péages et l'AdBlue saisis pour les camions des trajets entre les dates de départ et d'arrivée apparaissent ici.")}</Empty>;
  const total = items.filter((o) => sel[o._id]).reduce((s, o) => s + o.montant, 0);
  const save = async () => {
    setBusy(true);
    try { await api(`/missions/${m._id}/couts-lies`, { method: 'PUT', body: { operationIds: Object.keys(sel).filter((k) => sel[k]) } }); toast(L('Costs linked to the dossier', 'Coûts rattachés au dossier')); onSaved(); }
    catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <div className="card table-wrap" style={{ padding: 8 }}>
      <p className="muted small" style={{ margin: '4px 8px 10px' }}>{L('Suggested from the trip period. Tick the lines that belong to this dossier, then confirm.', 'Proposés selon la période des trajets. Cochez les lignes qui concernent ce dossier, puis confirmez.')}</p>
      <table className="tbl">
        <thead><tr><th /><th>Date</th><th>{L('Truck', 'Camion')}</th><th>{L('Type', 'Type')}</th><th>Note</th><th className="r">{L('Litres', 'Litres')}</th><th className="r">{L('Amount', 'Montant')}</th></tr></thead>
        <tbody>{items.map((o) => (
          <tr key={o._id}><td><input type="checkbox" disabled={!canWrite} checked={!!sel[o._id]} onChange={(e) => setSel({ ...sel, [o._id]: e.target.checked })} aria-label={L('Link', 'Rattacher')} /></td>
            <td>{fmtDate(o.date)}</td><td>{o.truck?.immatriculation}</td><td>{CAT_LABEL[o.categorie] || o.categorie}</td><td>{o.note}</td><td className="r num">{o.litres ? n2(o.litres) : ''}</td><td className="r num">{mny(o.montant)}</td></tr>
        ))}</tbody>
        <tfoot><tr><td colSpan={6}>{L('Selected', 'Sélection')}</td><td className="r num">{mny(total)}</td></tr></tfoot>
      </table>
      {canWrite && <div style={{ padding: 8 }}><button className="btn primary" disabled={busy} onClick={save}><Save size={16} />{L('Confirm the link', 'Confirmer le rattachement')}</button></div>}
    </div>
  );
}

/** Enregistre une modification partielle du dossier (trajets, frais) avec le même corps que le formulaire de dossier. */
function useDossierEdit(m, onSaved) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (patch) => {
    setBusy(true);
    try {
      await api(`/missions/${m._id}`, { method: 'PUT', body: payloadFrom(missionFields, { ...initialFrom(missionFields, {}, m), ...patch }) });
      toast(L('Dossier updated', 'Dossier modifié'));
      onSaved();
      return true;
    } catch (e) { toast(e.message, 'err'); return false; } finally { setBusy(false); }
  };
  return { save, busy };
}

/** Bloc « modifier » : affiche l'éditeur (brouillon local) avec Enregistrer / Annuler, sinon un bouton Modifier. */
function Editable({ canWrite, label, start, editor, onSave, busy, children }) {
  const [draft, setDraft] = useState(null);
  if (draft) {
    return (
      <div className="card" style={{ padding: 12 }}>
        {editor(draft, setDraft)}
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button className="btn primary" disabled={busy} onClick={async () => { if (await onSave(draft)) setDraft(null); }}><Save size={16} />{L('Save', 'Enregistrer')}</button>
          <button className="btn" disabled={busy} onClick={() => setDraft(null)}>{L('Cancel', 'Annuler')}</button>
        </div>
      </div>
    );
  }
  return (
    <>
      {canWrite && <div style={{ marginBottom: 10 }}><button className="btn" onClick={() => setDraft(start())}><Pencil size={16} />{label}</button></div>}
      {children}
    </>
  );
}

/** Accès de chaque chauffeur du dossier à l'application mobile : code WhatsApp, état du téléphone, retrait. */
function PhoneBar({ m }) {
  const drivers = [...new Map((m.trajets || []).filter((t) => t.chauffeur?._id).map((t) => [String(t.chauffeur._id), t.chauffeur])).values()];
  return (
    <section className="card" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', padding: '10px 14px', marginBottom: 12 }}>
      <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Smartphone size={16} /> {L('Driver phone app', 'Application mobile du chauffeur')}</strong>
      {drivers.length ? drivers.map((d) => <span key={d._id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{d.nom} <PairPhoneButton employe={String(d._id)} nom={d.nom} canWrite /></span>)
        : <span className="muted">{L('Add a driver on a trip (Trips tab), then send him his code here.', "Ajoutez un chauffeur sur un trajet (onglet Trajets), puis envoyez-lui son code ici.")}</span>}
      {m.statut === 'brouillon' && <span className="muted small">{L('Set the dossier to "Planned" or "In progress" first.', 'Passez d\'abord le dossier en « Planifiée » ou « En cours ».')}</span>}
    </section>
  );
}

function TripsTab({ m, canWrite, canPair, onSaved }) {
  const { save, busy } = useDossierEdit(m, onSaved);
  return (
    <Editable canWrite={canWrite} busy={busy} label={L('Edit trips and deplacement', 'Modifier les trajets et le déplacement')} start={() => tripsFromRow(m.trajets, m)}
      editor={(draft, setDraft) => <TripsEditor value={draft} onChange={setDraft} sub={m.type === 'soustraite'} />} onSave={(trajets) => save({ trajets })}><Trips m={m} canPair={canPair} /></Editable>
  );
}

function CostsTab({ m, canWrite, onSaved }) {
  const { save, busy } = useDossierEdit(m, onSaved);
  return (
    <Editable canWrite={canWrite} busy={busy} label={L('Edit costs', 'Modifier les frais')} start={() => (m.fraisDossier || []).map(({ _id, ...f }) => f)}
      editor={(draft, setDraft) => <FraisEditor value={draft} onChange={setDraft} />} onSave={(fraisDossier) => save({ fraisDossier })}><Costs m={m} /></Editable>
  );
}

function Documents({ m, canWrite, onSaved }) {
  const toast = useToast();
  const [type, setType] = useState('cmr');
  const add = () => pickFile(ACCEPT_DOCS, async (f) => {
    try { await upload(`/missions/${m._id}/documents?type=${type}`, f); toast(L('Document added', 'Document ajouté')); onSaved(); } catch (e) { toast(e.message, 'err'); }
  }, tooBig(toast));
  const remove = async (d) => {
    if (!window.confirm(L(`Delete ${d.nom}?`, `Supprimer ${d.nom} ?`))) return;
    try { await api(`/missions/${m._id}/documents/${d._id}`, { method: 'DELETE' }); toast(L('Document deleted', 'Document supprimé')); onSaved(); } catch (e) { toast(e.message, 'err'); }
  };
  const docs = m.documents || [];
  return (
    <div className="card" style={{ padding: 12 }}>
      {canWrite && (
        <div className="row-actions-bar" style={{ display: 'flex', gap: 8, alignItems: 'end', marginBottom: 12, flexWrap: 'wrap' }}>
          <label className="field"><span>{L('Document type', 'Type de document')}</span><select value={type} onChange={(e) => setType(e.target.value)}>{DOSSIER_DOCS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <button className="btn primary" onClick={add}><Paperclip size={16} />{L('Add a file (PDF, photo)', 'Ajouter un fichier (PDF, photo)')}</button>
        </div>
      )}
      {!docs.length ? <p className="muted">{L('No document yet: tryptic, CMR, packing list, invoices, BL, BAD…', 'Aucun document : triptyque, CMR, packing list, factures, BL, BAD…')}</p> : (
        <table className="tbl">
          <thead><tr><th>{L('Type', 'Type')}</th><th>{L('File', 'Fichier')}</th><th>{L('Added', 'Ajouté')}</th><th /></tr></thead>
          <tbody>{docs.map((d) => (
            <tr key={d._id}><td><Pill>{DOC_LABEL[d.type] || d.type}</Pill></td><td>{d.nom}</td><td>{fmtAt(d.at)}{d.par ? ` · ${d.par}` : ''}</td>
              <td className="r"><button className="icon-btn" aria-label={L('Download', 'Télécharger')} title={L('Download', 'Télécharger')} onClick={() => download(`/missions/${m._id}/documents/${d._id}`, d.nom).catch((e) => toast(e.message, 'err'))}><Download size={16} /></button>
                {canWrite && <button className="icon-btn danger" aria-label={L('Delete', 'Supprimer')} title={L('Delete', 'Supprimer')} onClick={() => remove(d)}><Trash2 size={16} /></button>}</td></tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}

function History({ m }) {
  const list = [...(m.historique || [])].reverse();
  if (!list.length) return <p className="muted">{L('No history for this dossier (created before the change log).', 'Pas d’historique (dossier créé avant le journal des modifications).')}</p>;
  return (
    <div className="card table-wrap" style={{ padding: 8 }}>
      <table className="tbl"><thead><tr><th>{L('When', 'Quand')}</th><th>{L('Who', 'Qui')}</th><th>{L('Action', 'Action')}</th><th>{L('Details', 'Détails')}</th></tr></thead>
        <tbody>{list.map((h, i) => <tr key={i}><td>{fmtAt(h.at)}</td><td>{h.par}</td><td>{h.action}</td><td>{h.details}</td></tr>)}</tbody></table>
    </div>
  );
}

export default function DossierDetail() {
  const { id } = useParams();
  const { user } = useApp();
  const toast = useToast();
  const [facturer, factureNode] = useFacturerDossier();
  const loc = useLocation();
  const [m, setM] = useState(null); const [tab, setTab] = useState(loc.state?.tab || 'trajets');
  const canWrite = user.role === 'admin' || user.role === 'saisie';
  const load = useCallback(() => api(`/missions/${id}`).then(setM).catch((e) => { toast(e.message, 'err'); setM(false); }), [id, toast]);
  useEffect(() => { load(); }, [load]);
  if (m === null) return <div className="center"><Spinner /></div>;
  if (m === false) return <div className="page"><Empty title={L('Dossier not found', 'Dossier introuvable')}><Link to="/missions">{L('Back to dossiers', 'Retour aux dossiers')}</Link></Empty></div>;
  const tabs = [['trajets', L('Trips and deplacement', 'Trajets et déplacement')], ['frais', L('Costs', 'Frais')], ['gasoil', L('Diesel / toll / AdBlue', 'Gasoil / péage / AdBlue')], ['documents', `${L('Documents', 'Documents')} (${(m.documents || []).length})`], ['historique', L('History', 'Historique')]];
  return (
    <div className="page" translate="no">
      <div className="page-head"><div><Link to="/missions" className="row-link"><ArrowLeft size={14} /> {L('Dossiers', 'Dossiers')}</Link><h1>{L('Dossier', 'Dossier')} {m.ref}</h1>
        <p className="muted">{m.client?.nom} · {fmtDate(m.dateMission)} · {m.villeCharge}{m.villeDecharge ? ` → ${m.villeDecharge}` : ''}{m.facture ? ` · ${L('Invoice', 'Facture')} ${m.facture.numero || L('(draft)', '(brouillon)')}` : ''}</p></div>
        {canWrite && peutFacturer(m) && <button className="btn primary" onClick={() => facturer(m, load)}><Receipt size={16} />{L('Invoice this dossier', 'Facturer ce dossier')}</button>}</div>
      {factureNode}
      {canWrite && !['terminee', 'annulee'].includes(m.statut) && <PhoneBar m={m} />}
      <section className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi label={L('Turnover excl. VAT', 'Chiffre HT')} value={mny(m.revenu ?? m.totalHT)} />
        <Kpi label={L('Costs', 'Coûts')} value={mny(m.coutTotal)} />
        <Kpi label={L('Margin', 'Marge')} value={mny(m.marge)} tone={neg(m.marge)} />
        <Kpi label="km camion / km client" value={`${n2((m.trajets || []).reduce((s, t) => s + (t.kmCamion || 0), 0))} / ${n2((m.trajets || []).reduce((s, t) => s + (t.kmClient || 0), 0))}`} />
      </section>
      <SubTabs value={tab} onChange={setTab} items={tabs} />
      {tab === 'trajets' && <TripsTab m={m} canWrite={canWrite && !m.facture} canPair={canWrite} onSaved={load} />}
      {tab === 'frais' && <CostsTab m={m} canWrite={canWrite && !m.facture} onSaved={load} />}
      {tab === 'gasoil' && <PeriodCosts m={m} canWrite={canWrite && !m.facture} onSaved={load} />}
      {tab === 'documents' && <Documents m={m} canWrite={canWrite} onSaved={load} />}
      {tab === 'historique' && <History m={m} />}
    </div>
  );
}
