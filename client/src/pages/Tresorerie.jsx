// « control cash » : onglet relevé bancaire (rapprochement avec paiements et caisse) ; « TMSA » : actions par dossier.
import React, { useEffect, useState } from 'react';
import { Link2, Upload } from 'lucide-react';
import { api, upload } from '../api.js';
import { Modal, Spinner, useToast } from '../components.jsx';
import { CrudPage, Pill } from '../crud.jsx';
import { n2, fmtDate, L, mny } from '../format.js';
import { pickFile, tooBig } from './shared.jsx';

function MatchModal({ line, onClose, onDone }) {
  const toast = useToast();
  const [items, setItems] = useState(null);
  useEffect(() => { api(`/releve-bancaire/${line._id}/suggestions`).then((d) => setItems(d.items)).catch((e) => { toast(e.message, 'err'); setItems([]); }); }, [line._id, toast]);
  const save = async (lien) => {
    try {
      const body = { date: line.date, libelle: line.libelle, reference: line.reference || '', montant: line.montant, sens: line.sens, observation: line.observation || '', pointe: !!lien, lien: lien || {} };
      await api(`/releve-bancaire/${line._id}`, { method: 'PUT', body }); toast(lien ? L('Line reconciled', 'Ligne pointée') : L('Reconciliation removed', 'Pointage retiré')); onDone();
    } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <Modal title={`${L('Reconcile', 'Rapprocher')} — ${line.libelle} (${mny(line.montant)})`} onClose={onClose}>
      <div translate="no">
        {!items ? <Spinner /> : !items.length ? <p className="muted">{L('No payment or cash movement of the same amount within ±10 days.', 'Aucun paiement ni mouvement de caisse du même montant à ± 10 jours.')}</p> : (
          <table className="tbl"><thead><tr><th>Date</th><th>{L('Movement', 'Mouvement')}</th><th className="r">{L('Amount', 'Montant')}</th><th /></tr></thead>
            <tbody>{items.map((s) => <tr key={`${s.type}-${s.id}`}><td>{fmtDate(s.date)}</td><td>{s.libelle}</td><td className="r num">{mny(s.montant)}</td><td className="r"><button className="btn" onClick={() => save({ type: s.type, id: s.id, libelle: s.libelle })}>{L('Match', 'Pointer')}</button></td></tr>)}</tbody></table>
        )}
        <div className="modal-foot">
          <button className="btn" onClick={() => save({ type: 'manuel', id: '', libelle: L('Checked manually', 'Pointé manuellement') })}>{L('Mark as checked without link', 'Pointer sans lien')}</button>
          {line.pointe && <button className="btn" onClick={() => save(null)}>{L('Unmatch', 'Retirer le pointage')}</button>}
        </div>
      </div>
    </Modal>
  );
}

/** Relevé bancaire : saisie ou import CSV, puis pointage avec les paiements et la caisse. */
export function ReleveBancaire() {
  const toast = useToast();
  const [match, setMatch] = useState(null);
  const importCsv = (reload) => pickFile('.csv,.txt', async (f) => {
    try { const r = await upload('/releve-bancaire/import', f); toast(L(`${r.crees} line(s) imported${r.doublons ? `, ${r.doublons} already imported (skipped)` : ''}`, `${r.crees} ligne(s) importée(s)${r.doublons ? `, ${r.doublons} déjà importée(s) (ignorée(s))` : ''}`)); reload(); } catch (e) { toast(e.message, 'err'); }
  }, tooBig(toast));
  return (
    <div translate="no">
      <CrudPage title={L('Bank statement', 'Relevé bancaire')} subtitle={L('Enter or import the bank lines, then match each one with a payment or a cash movement', 'Saisissez ou importez les lignes de la banque, puis pointez-les avec un paiement ou un mouvement de caisse')}
        endpoint="/releve-bancaire" dateFilter addLabel={L('New line', 'Nouvelle ligne')} defaults={{ sens: 'debit', pointe: false, lien: {} }}
        headExtra={({ reload }) => <button className="btn" onClick={() => importCsv(reload)}><Upload size={16} />{L('Import CSV', 'Importer un CSV')}</button>}
        filters={[{ key: 'sens', label: L('Direction', 'Sens'), options: [['credit', L('Credit (in)', 'Crédit (entrée)')], ['debit', L('Debit (out)', 'Débit (sortie)')]] }, { key: 'pointe', label: L('Reconciled', 'Pointée'), options: [['true', L('Yes', 'Oui')], ['false', L('No', 'Non')]] }]}
        kpis={(d) => [{ label: L('Lines', 'Lignes'), value: d.kpis?.total ?? 0 }, { label: L('To reconcile', 'À pointer'), value: d.kpis?.nonPointees ?? 0, tone: d.kpis?.nonPointees ? 'neg' : '' }, { label: L('Credits', 'Crédits'), value: mny(d.kpis?.credit) }, { label: L('Debits', 'Débits'), value: mny(d.kpis?.debit) }]}
        fields={[{ key: 'date', label: 'Date', type: 'date', required: true }, { key: 'libelle', label: L('Label', 'Libellé'), required: true }, { key: 'reference', label: L('Reference', 'Référence') }, { key: 'montant', label: L('Amount', 'Montant'), type: 'money' },
          { key: 'sens', label: L('Direction', 'Sens'), type: 'select', options: [['credit', L('Credit (in)', 'Crédit (entrée)')], ['debit', L('Debit (out)', 'Débit (sortie)')]] }, { key: 'pointe', label: 'pointe', hidden: true }, { key: 'lien', label: 'lien', hidden: true }, { key: 'observation', label: L('Note', 'Observation'), type: 'textarea' }]}
        columns={[{ label: 'Date', render: (r) => fmtDate(r.date) }, { label: L('Label', 'Libellé'), render: (r) => <span>{r.libelle}{r.reference ? <small className="muted" style={{ display: 'block' }}>{r.reference}</small> : null}</span> },
          { label: L('Credit', 'Crédit'), align: 'r', render: (r) => (r.sens === 'credit' ? mny(r.montant) : '') }, { label: L('Debit', 'Débit'), align: 'r', render: (r) => (r.sens === 'debit' ? mny(r.montant) : '') },
          { label: L('Reconciliation', 'Pointage'), render: (r) => (r.pointe ? <Pill tone="pos">{r.lien?.libelle || L('Reconciled', 'Pointée')}</Pill> : <Pill tone="warn">{L('To reconcile', 'À pointer')}</Pill>) }]}
        rowActions={(r, { reload }) => <button className="icon-btn" title={L('Reconcile', 'Pointer')} aria-label={L('Reconcile', 'Pointer')} onClick={() => setMatch({ line: r, reload })}><Link2 size={16} /></button>}
        emptyTitle={L('No bank line', 'Aucune ligne bancaire')} emptyText={L('Add lines or import the CSV from your bank.', 'Ajoutez des lignes ou importez le CSV de votre banque.')} />
      {match && <MatchModal line={match.line} onClose={() => setMatch(null)} onDone={() => { match.reload(); setMatch(null); }} />}
    </div>
  );
}

const TMSA_TYPES = [['inspection', 'Inspection'], ['audit', 'Audit'], ['formation', L('Training', 'Formation')], ['incident', 'Incident'], ['maintenance', 'Maintenance'], ['autre', L('Other', 'Autre')]];
/** TMSA (Tanker Management and Self-Assessment) : actions, inspections et audits rattachés à un dossier. */
export function Tmsa() {
  return (
    <div translate="no">
      <CrudPage title="TMSA" subtitle="Tanker Management and Self-Assessment — inspections, audits, incidents and follow-up actions per dossier" endpoint="/tmsa" dateFilter addLabel={L('New TMSA action', 'Nouvelle action TMSA')} defaults={{ type: 'inspection', statut: 'ouvert' }}
        filters={[{ key: 'mission', label: L('Dossier', 'Dossier'), type: 'ref', ref: { url: '/missions?limit=1000', label: (m) => `${m.ref} — ${m.client?.nom || ''}` } }, { key: 'type', label: 'Type', options: TMSA_TYPES }, { key: 'statut', label: L('Status', 'Statut'), options: [['ouvert', L('Open', 'Ouvert')], ['clos', L('Closed', 'Clos')]] }]}
        kpis={(d) => [{ label: L('Actions', 'Actions'), value: d.kpis?.total ?? 0 }, { label: L('Open', 'Ouvertes'), value: d.kpis?.ouvertes ?? 0, tone: d.kpis?.ouvertes ? 'warn' : '' }, { label: L('Closed', 'Closes'), value: d.kpis?.closes ?? 0 }, { label: L('Cost', 'Coût'), value: mny(d.kpis?.cout) }]}
        fields={[{ key: 'date', label: 'Date', type: 'date', required: true }, { key: 'mission', label: L('Dossier', 'Dossier'), type: 'ref', ref: { url: '/missions?limit=1000', label: (m) => `${m.ref} — ${m.client?.nom || ''}` }, required: true },
          { key: 'type', label: 'Type', type: 'select', options: TMSA_TYPES }, { key: 'statut', label: L('Status', 'Statut'), type: 'select', options: [['ouvert', L('Open', 'Ouvert')], ['clos', L('Closed', 'Clos')]] },
          { key: 'responsable', label: L('Owner', 'Responsable') }, { key: 'echeance', label: L('Due date', 'Échéance'), type: 'date' }, { key: 'cout', label: L('Cost', 'Coût'), type: 'money' },
          { key: 'description', label: 'Description', type: 'textarea' }, { key: 'observation', label: L('Note', 'Observation'), type: 'textarea' }]}
        columns={[{ label: 'Date', render: (r) => fmtDate(r.date) }, { label: L('Dossier', 'Dossier'), render: (r) => <strong>{r.mission?.ref}</strong> }, { label: 'Type', render: (r) => TMSA_TYPES.find(([k]) => k === r.type)?.[1] || r.type }, { label: 'Description', render: (r) => r.description },
          { label: L('Owner', 'Responsable'), render: (r) => r.responsable || '—' }, { label: L('Due', 'Échéance'), render: (r) => fmtDate(r.echeance) || '—' }, { label: L('Status', 'Statut'), render: (r) => <Pill tone={r.statut === 'clos' ? 'pos' : 'warn'}>{r.statut === 'clos' ? L('Closed', 'Clos') : L('Open', 'Ouvert')}</Pill> }]}
        emptyTitle={L('No TMSA action', 'Aucune action TMSA')} emptyText={L('Record inspections, audits and incidents linked to a dossier.', 'Enregistrez les inspections, audits et incidents liés à un dossier.')} />
    </div>
  );
}
