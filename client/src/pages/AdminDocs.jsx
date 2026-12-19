// Documents chauffeurs (passeport, visa, CNSS…), documents du bureau (juridique, leasing, CNSS, assurance, licence) et transporteurs, avec alarmes d'expiration.
import React from 'react';
import { Paperclip, XCircle } from 'lucide-react';
import { api, download, upload } from '../api.js';
import { useToast } from '../components.jsx';
import { CrudPage } from '../crud.jsx';
import { fmtDate, L } from '../format.js';
import { ReportPage } from './common.jsx';
import { ACCEPT_DOCS, DocStatusPill, pickFile, tooBig } from './shared.jsx';

export const ADMIN_DOC_TYPES = {
  chauffeur: [['passeport', L('Passport', 'Passeport')], ['visa', 'Visa'], ['cnss', 'CNSS'], ['permis', L('Driving licence', 'Permis de conduire')], ['carte_pro', L('Professional card', 'Carte professionnelle')], ['autre', L('Other', 'Autre')]],
  bureau: [['juridique', L('Legal documents', 'Documents juridiques')], ['leasing', L('Leasing contract', 'Contrat de leasing')], ['cnss', 'CNSS'], ['assurance', L('Insurance', 'Assurance')], ['licence_transport', L('Transport license', 'Licence de transport')], ['autre', L('Other', 'Autre')]],
  transporteur: [['licence', L('License', 'Licence')], ['assurance', L('Insurance', 'Assurance')], ['autre', L('Other', 'Autre')]],
};
const STATUS_FILTER = [['alerte', L('To watch', 'À surveiller')], ['expire', L('Expired', 'Expirés')]];
const TITLES = {
  chauffeur: [L('Driver documents', 'Documents chauffeurs'), L('Passport, visa, CNSS, driving licence… with scan and expiry alarms', 'Passeport, visa, CNSS, permis… avec scan et alarmes d’expiration')],
  bureau: [L('Office documents', 'Documents du bureau'), L('Legal documents, leasing contracts, CNSS, insurance, transport license', 'Documents juridiques, contrats de leasing, CNSS, assurances, licence de transport')],
  transporteur: [L('Carrier documents', 'Documents transporteurs'), L('Licenses and insurance of the carriers (HV Holland)', 'Licences et assurances des transporteurs (HV Holland)')],
};
const holder = (r) => r.employe?.nom || r.transporteur?.nom || L('Company', 'Société');

export function AdminDocuments({ scope }) {
  const toast = useToast();
  const [title, subtitle] = TITLES[scope];
  const attach = (row, reload) => pickFile(ACCEPT_DOCS, async (f) => {
    try { await upload(`/documents-admin/${row._id}/fichier`, f); toast(L('File attached', 'Fichier joint')); reload(); } catch (e) { toast(e.message, 'err'); }
  }, tooBig(toast));
  const detach = async (row, reload) => {
    if (!window.confirm(L('Remove the attached file?', 'Retirer le fichier joint ?'))) return;
    try { await api(`/documents-admin/${row._id}/fichier`, { method: 'DELETE' }); toast(L('File removed', 'Fichier retiré')); reload(); } catch (e) { toast(e.message, 'err'); }
  };
  const who = scope === 'chauffeur' ? [{ key: 'employe', label: L('Driver', 'Chauffeur'), type: 'ref', ref: 'chauffeurs', required: true }]
    : scope === 'transporteur' ? [{ key: 'transporteur', label: L('Carrier', 'Transporteur'), type: 'ref', ref: { url: '/transporteurs?limit=1000', label: (o) => o.nom }, required: true }] : [];
  return (
    <div translate="no">
      <CrudPage title={title} subtitle={subtitle} endpoint="/documents-admin" extraQuery={{ scope }} addLabel={L('New document', 'Nouveau document')} defaults={{ scope, type: ADMIN_DOC_TYPES[scope][0][0] }}
        filters={[...(scope === 'chauffeur' ? [{ key: 'employe', label: L('Driver', 'Chauffeur'), type: 'ref', ref: 'chauffeurs' }] : []), { key: 'type', label: 'Type', options: ADMIN_DOC_TYPES[scope] }, { key: 'statut', label: L('Status', 'État'), options: STATUS_FILTER }]}
        kpis={(d) => [{ label: L('Documents', 'Documents'), value: d.kpis?.total ?? 0 }, { label: L('Expired', 'Expirés'), value: d.kpis?.expire ?? 0, tone: d.kpis?.expire ? 'neg' : '' }, { label: L('≤ 7 days', '≤ 7 jours'), value: d.kpis?.j7 ?? 0, tone: d.kpis?.j7 ? 'neg' : '' }, { label: L('≤ 30 days', '≤ 30 jours'), value: (d.kpis?.j15 ?? 0) + (d.kpis?.j30 ?? 0) }]}
        fields={[{ key: 'scope', label: 'scope', hidden: true, default: scope }, ...who, { key: 'type', label: L('Document type', 'Type de document'), type: 'select', options: ADMIN_DOC_TYPES[scope] }, { key: 'numero', label: L('Number', 'Numéro') },
          { key: 'dateEmission', label: L('Issue date', "Date d'émission"), type: 'date' }, { key: 'dateExpiration', label: L('Expiry date', "Date d'expiration"), type: 'date' }, { key: 'observation', label: L('Note', 'Observation'), type: 'textarea' }]}
        columns={[...(scope === 'bureau' ? [] : [{ label: scope === 'chauffeur' ? L('Driver', 'Chauffeur') : L('Carrier', 'Transporteur'), render: (r) => <strong>{holder(r)}</strong> }]), { label: 'Type', render: (r) => r.typeLabel }, { label: L('Number', 'Numéro'), render: (r) => r.numero || '—' },
          { label: L('Expiry', 'Expiration'), render: (r) => fmtDate(r.dateExpiration) || '—' }, { label: L('Status', 'État'), render: (r) => <DocStatusPill r={r} /> },
          { label: 'Scan', render: (r) => (r.aFichier ? <button className="row-link" onClick={() => download(`/documents-admin/${r._id}/fichier`, r.fichierNom || 'document').catch((e) => toast(e.message, 'err'))}>{r.fichierNom || L('Download', 'Télécharger')}</button> : <span className="muted">—</span>) }]}
        rowActions={(r, { reload }) => <>
          <button className="icon-btn" title={L('Attach a scan', 'Joindre un scan')} aria-label={L('Attach a scan', 'Joindre un scan')} onClick={() => attach(r, reload)}><Paperclip size={16} /></button>
          {r.aFichier && <button className="icon-btn" title={L('Remove the scan', 'Retirer le scan')} aria-label={L('Remove the scan', 'Retirer le scan')} onClick={() => detach(r, reload)}><XCircle size={16} /></button>}
        </>}
        emptyTitle={L('No document', 'Aucun document')} emptyText={L('Add the documents with their expiry date to get alarms.', 'Ajoutez les documents avec leur date d’expiration pour recevoir les alarmes.')} />
    </div>
  );
}

/** Alarmes : documents expirés ou qui expirent dans les 30 jours. */
export function DocumentAlerts({ scope = '', title }) {
  return (
    <ReportPage title={title || L('Document alarms', 'Alarmes documents')} subtitle={L('Expired documents or expiring within 30 days (a renewed document hides the old one)', 'Documents expirés ou qui expirent dans les 30 jours (un document renouvelé masque l’ancien)')}
      endpoint="/alertes-documents" extraParams={scope ? { scope } : undefined}
      kpis={(d) => [{ label: L('Expired', 'Expirés'), value: d.kpis?.expire ?? 0, tone: d.kpis?.expire ? 'neg' : '' }, { label: L('≤ 7 days', '≤ 7 jours'), value: d.kpis?.j7 ?? 0, tone: d.kpis?.j7 ? 'neg' : '' }, { label: L('≤ 15 days', '≤ 15 jours'), value: d.kpis?.j15 ?? 0 }, { label: L('≤ 30 days', '≤ 30 jours'), value: d.kpis?.j30 ?? 0 }]}
      columns={[{ label: L('Holder', 'Titulaire'), render: (r) => <strong>{r.titulaire}</strong>, print: (r) => r.titulaire }, { label: 'Type', key: 'typeLabel' }, { label: L('Number', 'Numéro'), render: (r) => r.numero || '—' }, { label: L('Expiry', 'Expiration'), render: (r) => fmtDate(r.dateExpiration) },
        { label: L('Status', 'État'), render: (r) => <DocStatusPill r={r} />, print: (r) => (r.jours < 0 ? L(`Expired ${-r.jours} d ago`, `Expiré depuis ${-r.jours} j`) : L(`In ${r.jours} d`, `Dans ${r.jours} j`)) }]}
      emptyText={L('No document to watch. All good.', 'Aucun document à surveiller.')} />
  );
}
