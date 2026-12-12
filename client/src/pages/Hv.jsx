// HV Holland : transporteurs (avec alarmes licence / assurance) et dossiers avec prix de vente, prix d'achat, marge, documents et facture.
import React, { useState } from 'react';
import { Paperclip, Download, Trash2, Receipt, Plus } from 'lucide-react';
import { api, download, upload } from '../api.js';
import { Modal, NumInput, useToast } from '../components.jsx';
import { CrudPage, Pill } from '../crud.jsx';
import { n2, fmtDate, L } from '../format.js';
import { neg } from './common.jsx';
import { ACCEPT_DOCS, DocStatusPill, SubTabs, pickFile, tooBig } from './shared.jsx';
import { AdminDocuments } from './AdminDocs.jsx';

const HV_DOCS = [['facture', L('Invoice', 'Facture')], ['packing_list', 'Packing list'], ['cmr', 'CMR'], ['bl_ferry', 'BL ferry'], ['bad', 'BAD'], ['autre', L('Other', 'Autre')]];
const HV_DOC_LABEL = Object.fromEntries(HV_DOCS);
const ST = { ouvert: [L('Open', 'Ouvert'), 'warn'], facture: [L('Invoiced', 'Facturé'), 'pos'], annule: [L('Cancelled', 'Annulé'), ''] };
const eur = (v, d = 'EUR') => `${n2(v)} ${d}`;
const saleOf = (f) => (f.modeVente === 'km' ? (f.km || 0) * (f.prixKm || 0) : f.modeVente === 'forfait' ? (f.forfait || 0) : 0) + (f.services || []).reduce((s, x) => s + (x.montant || 0), 0);

function ServicesEditor({ value, onChange }) {
  const list = value || [];
  const upd = (i, k, v) => onChange(list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div className="op-lines">
      <div className="op-lines-head"><strong>{L('Services', 'Services')}</strong><span className="muted small">{L('Ferry, waiting time, customs…', 'Ferry, attente, douane…')}</span></div>
      {list.map((x, i) => (
        <div className="op-line" key={i}>
          <input value={x.libelle} placeholder={L('Service', 'Service')} onChange={(e) => upd(i, 'libelle', e.target.value)} aria-label={L('Service', 'Service')} />
          <NumInput value={x.montant} onChange={(v) => upd(i, 'montant', v)} suffix="EUR" aria-label={L('Amount', 'Montant')} />
          <button type="button" className="icon-btn danger" aria-label={L('Remove', 'Retirer')} onClick={() => onChange(list.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
        </div>
      ))}
      <div><button type="button" className="chip-btn" onClick={() => onChange([...list, { libelle: '', montant: 0 }])}><Plus size={13} /> {L('Add a service', 'Ajouter un service')}</button></div>
    </div>
  );
}

const dossierFields = [
  { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'statut', label: L('Status', 'Statut'), type: 'select', options: [['ouvert', L('Open', 'Ouvert')], ['annule', L('Cancelled', 'Annulé')]] },
  { key: 'clientNom', label: 'Client', required: true }, { key: 'clientTva', label: L('Client VAT number', 'N° TVA client') }, { key: 'clientAdresse', label: L('Client address', 'Adresse client'), span: 2 },
  { key: 'transporteur', label: L('Carrier', 'Transporteur'), type: 'ref', ref: { url: '/transporteurs?limit=1000&actif=true', label: (o) => o.nom }, empty: '—' }, { key: 'marchandise', label: L('Goods', 'Marchandise') },
  { key: 'depart', label: L('From', 'Départ') }, { key: 'arrivee', label: L('To', 'Arrivée') }, { key: 'dateChargement', label: L('Loading date', 'Date de chargement'), type: 'date' }, { key: 'dateLivraison', label: L('Delivery date', 'Date de livraison'), type: 'date' },
  { key: 'modeVente', label: L('Selling price', 'Prix de vente'), type: 'select', options: [['forfait', L('Fixed price', 'Forfait')], ['km', L('Per km', 'Au km')], ['services', L('Services only', 'Services seuls')]] },
  { key: 'forfait', label: L('Fixed price', 'Forfait'), type: 'money', suffix: 'EUR', show: (f) => f.modeVente === 'forfait' }, { key: 'km', label: 'km', type: 'number', suffix: 'km', show: (f) => f.modeVente === 'km' }, { key: 'prixKm', label: L('Price per km', 'Prix au km'), type: 'number', suffix: 'EUR/km', show: (f) => f.modeVente === 'km' },
  { key: 'services', label: L('Services', 'Services'), type: 'custom', default: [], span: 2, render: (v, c) => <ServicesEditor value={v} onChange={c} /> },
  { key: 'prixAchat', label: L('Purchase price (carrier)', 'Prix d’achat (transporteur)'), type: 'money', suffix: 'EUR' }, { key: 'tva', label: L('VAT %', 'TVA %'), type: 'number', suffix: '%' },
  { key: '_recap', label: L('Summary', 'Récapitulatif'), type: 'custom', noPayload: true, span: 2, render: (_v, _c, f) => { const s = saleOf(f); return <div className="op-total"><span>{L('Sale', 'Vente')} <b>{eur(s)}</b></span><span>{L('Purchase', 'Achat')} <b>{eur(f.prixAchat)}</b></span><span className={neg(s - (f.prixAchat || 0))}>{L('Margin', 'Marge')} <b>{eur(s - (f.prixAchat || 0))}</b></span></div>; } },
  { key: 'observation', label: L('Note', 'Observation'), type: 'textarea' },
];

function DocsModal({ row, onClose, onChanged }) {
  const toast = useToast();
  const [d, setD] = useState(row); const [type, setType] = useState('cmr');
  const add = () => pickFile(ACCEPT_DOCS, async (f) => { try { setD(await upload(`/hv/dossiers/${d._id}/documents?type=${type}`, f)); toast(L('Document added', 'Document ajouté')); onChanged(); } catch (e) { toast(e.message, 'err'); } }, tooBig(toast));
  const remove = async (doc) => {
    if (!window.confirm(L(`Delete ${doc.nom}?`, `Supprimer ${doc.nom} ?`))) return;
    try { await api(`/hv/dossiers/${d._id}/documents/${doc._id}`, { method: 'DELETE' }); setD({ ...d, documents: d.documents.filter((x) => x._id !== doc._id) }); onChanged(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <Modal title={`${L('Documents', 'Documents')} — ${d.ref}`} onClose={onClose}>
      <div translate="no">
        <div style={{ display: 'flex', gap: 8, alignItems: 'end', marginBottom: 12, flexWrap: 'wrap' }}>
          <label className="field"><span>Type</span><select value={type} onChange={(e) => setType(e.target.value)}>{HV_DOCS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <button className="btn primary" onClick={add}><Paperclip size={16} />{L('Add a file', 'Ajouter un fichier')}</button>
        </div>
        {!(d.documents || []).length ? <p className="muted">{L('No document: invoice, packing list, CMR, BL ferry, BAD…', 'Aucun document : facture, packing list, CMR, BL ferry, BAD…')}</p> : (
          <table className="tbl"><tbody>{d.documents.map((x) => (
            <tr key={x._id}><td><Pill>{HV_DOC_LABEL[x.type] || x.type}</Pill></td><td>{x.nom}</td>
              <td className="r"><button className="icon-btn" aria-label={L('Download', 'Télécharger')} onClick={() => download(`/hv/dossiers/${d._id}/documents/${x._id}`, x.nom).catch((e) => toast(e.message, 'err'))}><Download size={16} /></button>
                <button className="icon-btn danger" aria-label={L('Delete', 'Supprimer')} onClick={() => remove(x)}><Trash2 size={16} /></button></td></tr>
          ))}</tbody></table>
        )}
      </div>
    </Modal>
  );
}

function HvDossiers() {
  const toast = useToast();
  const [docs, setDocs] = useState(null);
  const invoice = async (r, reload) => {
    if (!window.confirm(L(`Create the invoice for ${r.ref} (${eur(r.prixVente, r.devise)})? The dossier will be locked.`, `Créer la facture du dossier ${r.ref} (${eur(r.prixVente, r.devise)}) ? Le dossier sera verrouillé.`))) return;
    try { const d = await api(`/hv/dossiers/${r._id}/facturer`, { method: 'POST' }); toast(`${L('Invoice', 'Facture')} ${d.facture.numero}`); reload(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <>
      <CrudPage title="HV Holland — dossiers" subtitle={L('Selling price (per km, fixed price or services), carrier purchase price and margin; documents and invoice per dossier', 'Prix de vente (au km, forfait ou services), prix d’achat transporteur et marge ; documents et facture par dossier')}
        endpoint="/hv/dossiers" dateFilter addLabel={L('New dossier', 'Nouveau dossier')} fields={dossierFields} defaults={{ statut: 'ouvert', modeVente: 'forfait', devise: 'EUR', tva: 0 }} rowLock={(r) => r.statut === 'facture'}
        filters={[{ key: 'transporteur', label: L('Carrier', 'Transporteur'), type: 'ref', ref: { url: '/transporteurs?limit=1000', label: (o) => o.nom } }, { key: 'statut', label: L('Status', 'Statut'), options: Object.entries(ST).map(([k, [l]]) => [k, l]) }]}
        kpis={(d) => [{ label: L('Dossiers', 'Dossiers'), value: d.kpis?.total ?? 0, sub: `${d.kpis?.ouverts ?? 0} ${L('open', 'ouverts')}` }, { label: L('Sales', 'Ventes'), value: eur(d.kpis?.vente) }, { label: L('Purchases', 'Achats'), value: eur(d.kpis?.achat) }, { label: L('Margin', 'Marge'), value: eur(d.kpis?.marge), tone: neg(d.kpis?.marge) }]}
        columns={[{ label: L('Dossier', 'Dossier'), render: (r) => <span><strong>{r.ref}</strong><small className="muted" style={{ display: 'block' }}>{fmtDate(r.date)}</small></span> }, { label: 'Client', render: (r) => r.clientNom },
          { label: L('Trip', 'Trajet'), render: (r) => `${r.depart || '?'} → ${r.arrivee || '?'}` }, { label: L('Carrier', 'Transporteur'), render: (r) => r.transporteur?.nom || '—' },
          { label: L('Sale', 'Vente'), align: 'r', render: (r) => n2(r.prixVente) }, { label: L('Purchase', 'Achat'), align: 'r', render: (r) => n2(r.prixAchat) }, { label: L('Margin', 'Marge'), align: 'r', render: (r) => <span className={neg(r.marge)}>{n2(r.marge)}</span> },
          { label: L('Status', 'Statut'), render: (r) => <span><Pill tone={ST[r.statut]?.[1]}>{ST[r.statut]?.[0]}</Pill>{r.facture?.numero && <small className="muted" style={{ display: 'block' }}>{r.facture.numero}</small>}</span> }]}
        rowActions={(r, { reload }) => <>
          <button className="icon-btn" title={L('Documents', 'Documents')} aria-label={L('Documents', 'Documents')} onClick={() => setDocs({ row: r, reload })}><Paperclip size={16} /></button>
          {r.statut === 'ouvert' && <button className="icon-btn" title={L('Create the invoice', 'Créer la facture')} aria-label={L('Create the invoice', 'Créer la facture')} onClick={() => invoice(r, reload)}><Receipt size={16} /></button>}
        </>}
        emptyTitle={L('No HV dossier', 'Aucun dossier HV')} emptyText={L('Create a dossier with its selling and purchase price.', 'Créez un dossier avec son prix de vente et son prix d’achat.')} />
      {docs && <DocsModal row={docs.row} onClose={() => setDocs(null)} onChanged={docs.reload} />}
    </>
  );
}

function Carriers() {
  return (
    <CrudPage title={L('HV Holland — carriers', 'HV Holland — transporteurs')} subtitle={L('Carriers with license and insurance expiry (alarms in "allarms")', 'Transporteurs avec expiration de licence et d’assurance (alarmes dans « allarms »)')} endpoint="/transporteurs" addLabel={L('New carrier', 'Nouveau transporteur')} defaults={{ actif: true }}
      fields={[{ key: 'nom', label: L('Name', 'Nom'), required: true }, { key: 'contact', label: 'Contact' }, { key: 'telephone', label: L('Phone', 'Téléphone') }, { key: 'email', label: 'Email' }, { key: 'adresse', label: L('Address', 'Adresse') }, { key: 'ville', label: L('City', 'Ville') },
        { key: 'licence', label: L('License number', 'N° de licence') }, { key: 'licenceExpiration', label: L('License expiry', 'Expiration licence'), type: 'date' }, { key: 'assurance', label: L('Insurance (policy)', 'Assurance (police)') }, { key: 'assuranceExpiration', label: L('Insurance expiry', 'Expiration assurance'), type: 'date' },
        { key: 'actif', label: L('Active', 'Actif'), type: 'check' }, { key: 'notes', label: 'Notes', type: 'textarea' }]}
      columns={[{ label: L('Carrier', 'Transporteur'), render: (r) => <strong>{r.nom}</strong> }, { label: 'Contact', render: (r) => [r.contact, r.telephone].filter(Boolean).join(' · ') || '—' },
        { label: L('License', 'Licence'), render: (r) => (r.licenceExpiration ? <span>{r.licence} <DocStatusPill r={expiry(r.licenceExpiration)} /></span> : r.licence || '—') },
        { label: L('Insurance', 'Assurance'), render: (r) => (r.assuranceExpiration ? <span>{r.assurance} <DocStatusPill r={expiry(r.assuranceExpiration)} /></span> : r.assurance || '—') }]}
      emptyTitle={L('No carrier', 'Aucun transporteur')} />
  );
}
/** Statut d'échéance calculé côté client (même seuils que le serveur : 7 / 15 / 30 jours). */
function expiry(date) {
  const jours = Math.round((new Date(date) - new Date(new Date().toISOString().slice(0, 10))) / 86400000);
  return { jours, statut: jours < 0 ? 'expire' : jours <= 7 ? 'j7' : jours <= 15 ? 'j15' : jours <= 30 ? 'j30' : 'valide' };
}

export default function HvHolland() {
  const [tab, setTab] = useState('dossiers');
  return (
    <div translate="no">
      <SubTabs value={tab} onChange={setTab} items={[['dossiers', L('Dossiers', 'Dossiers')], ['transporteurs', L('Carriers', 'Transporteurs')], ['documents', L('Carrier documents', 'Documents transporteurs')]]} />
      {tab === 'dossiers' && <HvDossiers />}
      {tab === 'transporteurs' && <Carriers />}
      {tab === 'documents' && <AdminDocuments scope="transporteur" />}
    </div>
  );
}
