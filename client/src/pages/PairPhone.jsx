// Téléphone d'un chauffeur : envoyer le code par WhatsApp, voir s'il est appairé, le retirer (téléphone perdu ou volé).
import React, { useCallback, useEffect, useState } from 'react';
import { Copy, MessageCircle, Smartphone, Unlink } from 'lucide-react';
import { api } from '../api.js';
import { Modal, Spinner, useToast } from '../components.jsx';
import { Pill } from '../crud.jsx';
import { L } from '../format.js';

const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString(L('en-GB', 'fr-FR'), { dateStyle: 'short', timeStyle: 'short' }) : '—');

function PairPanel({ employe, nom, canWrite, onClose }) {
  const toast = useToast();
  const [rows, setRows] = useState(null); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { const d = await api('/driver-pairings'); setRows(d.items.filter((p) => p.employe._id === employe)); } catch (e) { toast(e.message, 'err'); setRows([]); }
  }, [employe, toast]);
  useEffect(() => { load(); }, [load]);
  const paired = rows?.find((p) => p.etat === 'paired'); const pending = rows?.find((p) => p.etat === 'pending');
  const act = async (fn) => { setBusy(true); try { await fn(); await load(); } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); } };
  const sendCode = () => act(async () => {
    const p = await api('/driver-pairings', { method: 'POST', body: { employe } });
    window.open(p.whatsapp, '_blank', 'noopener');
  });
  const copyLink = async (link) => {
    try { await navigator.clipboard.writeText(link); toast(L('Link copied', 'Lien copié')); } catch { window.prompt(L('Copy this link', 'Copiez ce lien'), link); }
  };
  const unpair = (p) => {
    if (window.confirm(L(`Remove the phone of ${nom}? It stops working immediately.`, `Retirer le téléphone de ${nom} ? Il cessera de fonctionner immédiatement.`))) act(() => api(`/driver-pairings/${p._id}`, { method: 'DELETE' }));
  };
  return (
    <Modal wide title={`${L('Phone of', 'Téléphone de')} ${nom}`} onClose={onClose}>
      {!rows ? <div className="center"><Spinner /></div> : (
        <div className="form pair-panel">
          <p className="muted">{L('The driver taps the WhatsApp link once; his phone then stays signed in as long as he has an open dossier.', "Le chauffeur ouvre le lien WhatsApp une seule fois ; son téléphone reste ensuite connecté tant qu'il a un dossier ouvert.")}</p>
          <div><Pill tone={paired ? 'pos' : pending ? 'warn' : ''}>{paired ? L('Phone paired', 'Téléphone appairé') : pending ? L('Code sent, not used yet', 'Code envoyé, pas encore utilisé') : L('No phone', 'Aucun téléphone')}</Pill></div>
          {paired && <p className="muted small">{L('Paired', 'Appairé')} {fmtWhen(paired.pairedAt)} · {L('last seen', 'dernière activité')} {fmtWhen(paired.lastSeenAt)}</p>}
          {pending && <p className="muted small">{L('Code', 'Code')} <b style={{ letterSpacing: 2 }}>{pending.code}</b> · <button type="button" className="row-link" onClick={() => copyLink(pending.link)}><Copy size={13} /> {L('Copy link', 'Copier le lien')}</button></p>}
          {canWrite && <div className="modal-foot">
            {paired && <button className="btn" disabled={busy} onClick={() => unpair(paired)}><Unlink size={16} /> {L('Remove this phone', 'Retirer ce téléphone')}</button>}
            <button className="btn primary" disabled={busy} onClick={sendCode}><MessageCircle size={16} /> {paired ? L('Pair a new phone (WhatsApp)', 'Appairer un nouveau téléphone (WhatsApp)') : pending ? L('New code (WhatsApp)', 'Nouveau code (WhatsApp)') : L('Send code (WhatsApp)', 'Envoyer le code (WhatsApp)')}</button>
          </div>}
        </div>
      )}
    </Modal>
  );
}

/** Bouton « Téléphone » : à placer à côté d'un chauffeur. */
export default function PairPhoneButton({ employe, nom, canWrite }) {
  const [open, setOpen] = useState(false);
  if (!employe) return null;
  return (
    <>
      <button type="button" className="btn small" onClick={(e) => { e.stopPropagation(); setOpen(true); }} title={L('Phone app access', "Accès à l'application mobile")}><Smartphone size={14} /> {L('Phone', 'Téléphone')}</button>
      {open && <span onClick={(e) => e.stopPropagation()}><PairPanel employe={employe} nom={nom} canWrite={canWrite} onClose={() => setOpen(false)} /></span>}
    </>
  );
}
