import React, { useEffect, useState } from 'react';
import { Hash, Save } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components.jsx';
import { todayStr } from '../format.js';

/** Paramètres : dernier numéro de facture utilisé ; la prochaine facture émise prend le suivant. */
export default function NumeroFactureCard() {
  const toast = useToast();
  const [dernier, setDernier] = useState('');
  useEffect(() => { api('/numerotation-factures').then((d) => setDernier(d.dernier == null ? '' : String(d.dernier))).catch((e) => toast(e.message, 'err')); }, []); // eslint-disable-line
  const jour = todayStr();
  const prochain = dernier === '' ? '' : `${jour.slice(2, 4)}${jour.slice(5, 7)}-F-${String(Number(dernier) + 1).padStart(5, '0')}`;
  const save = async (e) => {
    e.preventDefault();
    try { await api('/numerotation-factures', { method: 'PUT', body: { dernier: Number(dernier) } }); toast('Numérotation enregistrée'); } catch (x) { toast(x.message, 'err'); }
  };
  return (
    <form className="card form" onSubmit={save}>
      <div className="card-head"><h3><Hash size={18} />Numéro des factures</h3></div>
      <label className="field"><span>Dernier numéro de facture utilisé (ex. 665)</span>
        <input inputMode="numeric" required maxLength={5} value={dernier} onChange={(e) => setDernier(e.target.value.replace(/\D/g, ''))} style={{ maxWidth: 220 }} /></label>
      {prochain ? <p className="muted small" style={{ margin: 0 }}><span>Prochaine facture émise :</span> <b translate="no">{prochain}</b></p>
        : <p className="muted small" style={{ margin: 0 }}>Tant que ce champ est vide, l’ancien format est utilisé.</p>}
      <div className="modal-foot"><button className="btn primary"><Save size={17} />Enregistrer</button></div>
    </form>
  );
}
