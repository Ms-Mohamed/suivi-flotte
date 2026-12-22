// Lien facture ↔ dossiers : c'est lui qui fait passer le montant facturé dans le revenu du dossier et de son camion.
import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Modal, Spinner, useToast } from '../components.jsx';
import { idOf } from '../crud.jsx';
import { L, fmtDate, mny } from '../format.js';

/** Cases à cocher : dossiers terminés du client, pas encore facturés (ou déjà sur cette facture). */
export function ChoixDossiers({ client, factureId, value = [], onChange }) {
  const toast = useToast();
  const [items, setItems] = useState(null);
  useEffect(() => {
    let actif = true;
    setItems(null);
    if (!client) return undefined;
    api(`/missions?client=${client}&statut=terminee&limit=1000`).then(({ items: liste }) => {
      if (!actif) return;
      const libres = liste.filter((m) => !m.facture || (factureId && idOf(m.facture) === factureId));
      setItems(libres);
      const gardes = value.filter((id) => libres.some((m) => m._id === id));   // le client a changé : ses dossiers seulement
      if (gardes.length !== value.length) onChange(gardes);
    }).catch((e) => toast(e.message, 'err'));
    return () => { actif = false; };
  }, [client, factureId]); // eslint-disable-line
  if (!client) return null;
  return (
    <div className="stack" translate="no">
      <strong>{L('Dossiers on this invoice', 'Dossiers de cette facture')}</strong>
      <small className="muted">{L('Tick the dossier: the invoice amount becomes its revenue and the revenue of its truck.', 'Cochez le dossier : le montant de la facture devient son revenu et celui de son camion.')}</small>
      {!items ? <Spinner /> : !items.length ? <p className="muted">{L('No finished dossier waiting for an invoice for this customer.', 'Aucun dossier terminé à facturer pour ce client.')}</p>
        : <div className="pick-list">{items.map((m) => <label key={m._id}>
          <input type="checkbox" checked={value.includes(m._id)} onChange={(e) => onChange(e.target.checked ? [...value, m._id] : value.filter((id) => id !== m._id))} />
          <span>{`${m.ref} — ${m.villeCharge} → ${m.villeDecharge} (${fmtDate(m.dateMission)})${m.truck?.immatriculation ? ` · ${m.truck.immatriculation}` : ''}`}</span><b>{mny(m.totalHT)}</b>
        </label>)}</div>}
    </div>
  );
}

export const sansDossier = (f) => f.statut !== 'annulee' && !f.missions?.length && !f.locations?.length;

/** Rattacher une facture saisie à la main, même émise ou payée. */
export function LierDossiers({ facture, onClose, onDone }) {
  const toast = useToast();
  const [ids, setIds] = useState([]); const [busy, setBusy] = useState(false);
  const lier = async () => {
    setBusy(true);
    try { await api(`/factures/${facture._id}/dossiers`, { method: 'POST', body: { missions: ids } }); toast(L('Invoice linked: the revenue is up to date', 'Facture rattachée : le revenu est à jour')); onDone(); onClose(); }
    catch (e) { toast(e.message, 'err'); setBusy(false); }
  };
  return (
    <Modal title={`${L('Link to a dossier', 'Rattacher à un dossier')} — ${facture.numero || L('draft', 'brouillon')}`} onClose={onClose} wide>
      <div className="form">
        <ChoixDossiers client={idOf(facture.client)} value={ids} onChange={setIds} />
        <div className="modal-foot" translate="no"><button className="btn" onClick={onClose}>{L('Cancel', 'Annuler')}</button><button className="btn primary" disabled={busy || !ids.length} onClick={lier}>{L('Link', 'Rattacher')}</button></div>
      </div>
    </Modal>
  );
}
