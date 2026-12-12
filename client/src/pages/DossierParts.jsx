// Éléments du formulaire de dossier : trajets (déplacements A → B, km camion / km client, avances) et frais du dossier.
import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { NumInput } from '../components.jsx';
import { RefSelect, REFS, idOf } from '../crud.jsx';
import { L } from '../format.js';

export const FRAIS_CATS = [['parking', 'Parking'], ['telephone', L('Telephone', 'Téléphone')], ['ma', 'MA'], ['cmr', 'CMR'], ['tryptique', L('Tryptic', 'Triptyque')], ['autre', L('Other', 'Autre')]];
export const FRAIS_LABEL = Object.fromEntries(FRAIS_CATS);
export const DOSSIER_DOCS = [['tryptique', L('Tryptic', 'Triptyque')], ['cmr', 'CMR'], ['packing_list', 'Packing list'], ['facture', L('Invoice', 'Facture')], ['bl', 'BL'], ['bad', 'BAD'], ['autre', L('Other', 'Autre')]];
export const AVANCE_MODES = [['especes', L('Cash', 'Espèces')], ['virement', L('Transfer', 'Virement')], ['carte', L('Card', 'Carte')], ['cheque', L('Cheque', 'Chèque')]];

const EMPTY_TRIP = { truck: '', chauffeur: '', remorque: '', depart: '', arrivee: '', dateDepart: '', dateArrivee: '', kmCamion: 0, kmClient: 0, avance: 0, avanceMode: 'especes', depensesChauffeur: 0, note: '' };
/** Trajets reçus du serveur (camion / chauffeur peuplés) → identifiants pour le formulaire. */
export const tripsFromRow = (list) => (list || []).map(({ _id, ...t }) => ({ ...EMPTY_TRIP, ...t, truck: idOf(t.truck), chauffeur: idOf(t.chauffeur) }));

function Field({ label, children }) {
  return <label className="field trip-field"><span>{label}</span>{children}</label>;
}

export function TripsEditor({ value, onChange }) {
  const list = value || [];
  const upd = (i, k, v) => onChange(list.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  return (
    <div className="op-lines" translate="no">
      <div className="op-lines-head"><strong>{L('Deplacement — trips from A to B', 'Déplacement — trajets du point A au point B')}</strong><span className="muted small">{L('One line per trip (e.g. 1 truck national + 1 international)', 'Une ligne par trajet (ex. 1 camion national + 1 international)')}</span></div>
      {list.map((t, i) => (
        <div className="trip-card" key={i}>
          <div className="trip-card-head"><strong>{L('Trip', 'Trajet')} {i + 1}</strong><button type="button" className="icon-btn danger" aria-label={L('Remove trip', 'Retirer le trajet')} onClick={() => onChange(list.filter((_, j) => j !== i))}><Trash2 size={16} /></button></div>
          <div className="trip-grid">
            <Field label={L('From (A)', 'Départ (A)')}><input value={t.depart} onChange={(e) => upd(i, 'depart', e.target.value)} /></Field>
            <Field label={L('To (B)', 'Arrivée (B)')}><input value={t.arrivee} onChange={(e) => upd(i, 'arrivee', e.target.value)} /></Field>
            <Field label={L('Departure date', 'Date de départ')}><input type="date" value={t.dateDepart} onChange={(e) => upd(i, 'dateDepart', e.target.value)} /></Field>
            <Field label={L('Arrival date', "Date d'arrivée")}><input type="date" value={t.dateArrivee} onChange={(e) => upd(i, 'dateArrivee', e.target.value)} /></Field>
            <Field label={L('Truck', 'Camion')}><RefSelect url={REFS.trucks.url} label={REFS.trucks.label} value={t.truck} onChange={(v) => upd(i, 'truck', v)} empty="—" /></Field>
            <Field label={L('Driver', 'Chauffeur')}><RefSelect url={REFS.chauffeurs.url} label={REFS.chauffeurs.label} value={t.chauffeur} onChange={(v) => upd(i, 'chauffeur', v)} empty="—" /></Field>
            <Field label={L('Trailer', 'Remorque')}><input value={t.remorque} onChange={(e) => upd(i, 'remorque', e.target.value)} /></Field>
            <Field label="km camion"><NumInput value={t.kmCamion} onChange={(v) => upd(i, 'kmCamion', v)} suffix="km" aria-label="km camion" /></Field>
            <Field label="km client"><NumInput value={t.kmClient} onChange={(v) => upd(i, 'kmClient', v)} suffix="km" aria-label="km client" /></Field>
            <Field label={L('Advance to driver', 'Avance au chauffeur')}><NumInput value={t.avance} onChange={(v) => upd(i, 'avance', v)} suffix="DHS" aria-label="avance" /></Field>
            <Field label={L('Advance paid by', 'Avance payée par')}><select value={t.avanceMode} onChange={(e) => upd(i, 'avanceMode', e.target.value)}>{AVANCE_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label={L('Driver expenses', 'Dépenses du chauffeur')}><NumInput value={t.depensesChauffeur} onChange={(v) => upd(i, 'depensesChauffeur', v)} suffix="DHS" aria-label="dépenses" /></Field>
          </div>
        </div>
      ))}
      <div><button type="button" className="chip-btn" onClick={() => onChange([...list, { ...EMPTY_TRIP }])}><Plus size={13} /> {L('Add a trip', 'Ajouter un trajet')}</button></div>
    </div>
  );
}

export function FraisEditor({ value, onChange }) {
  const list = value || [];
  const upd = (i, k, v) => onChange(list.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  return (
    <div className="op-lines" translate="no">
      <div className="op-lines-head"><strong>{L('Costs per shipment', 'Frais par expédition')}</strong><span className="muted small">{L('Parking, telephone, MA, CMR, tryptic and others', 'Parking, téléphone, MA, CMR, triptyque et autres')}</span></div>
      {list.map((l, i) => (
        <div className="op-line frais-line" key={i}>
          <select value={l.categorie} onChange={(e) => upd(i, 'categorie', e.target.value)} aria-label="Type">{FRAIS_CATS.map(([v, lb]) => <option key={v} value={v}>{lb}</option>)}</select>
          <NumInput value={l.montant} onChange={(v) => upd(i, 'montant', v)} suffix="DHS" aria-label={L('Amount', 'Montant')} />
          <input value={l.note || ''} placeholder="Note" onChange={(e) => upd(i, 'note', e.target.value)} aria-label="Note" />
          <button type="button" className="icon-btn danger" aria-label={L('Remove', 'Retirer')} onClick={() => onChange(list.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
        </div>
      ))}
      <div><button type="button" className="chip-btn" onClick={() => onChange([...list, { categorie: 'parking', montant: 0, note: '', date: '' }])}><Plus size={13} /> {L('Add a cost', 'Ajouter un frais')}</button></div>
    </div>
  );
}
