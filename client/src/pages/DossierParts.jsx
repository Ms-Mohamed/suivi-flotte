// Éléments du formulaire de dossier : trajets (déplacements A → B, km camion / km client, avances) et frais du dossier.
import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { NumInput } from '../components.jsx';
import { RefSelect, REFS, idOf, useOptions } from '../crud.jsx';
import { L } from '../format.js';
import { typeTrajet } from '../../../shared/salaire.js';

export const ZONE_LABEL = { maroc: L('Morocco', 'Maroc'), etranger: L('Abroad', 'Étranger') };
/** Type de chauffeur du trajet : règle les questions posées sur son téléphone et la paie par jour. */
const TYPE_LABEL = { maroc: L('National', 'National'), etranger: L('International', 'International'), mixte: L('Both (Morocco, then abroad)', 'Les deux (Maroc puis étranger)') };

export const FRAIS_CATS = [['parking', 'Parking'], ['telephone', L('Telephone', 'Téléphone')], ['ma', 'MA'], ['cmr', 'CMR'], ['tryptique', L('Tryptic', 'Triptyque')], ['autre', L('Other', 'Autre')]];
export const FRAIS_LABEL = Object.fromEntries(FRAIS_CATS);
export const DOSSIER_DOCS = [['tryptique', L('Tryptic', 'Triptyque')], ['cmr', 'CMR'], ['packing_list', 'Packing list'], ['facture', L('Invoice', 'Facture')], ['bl', 'BL'], ['bad', 'BAD'], ['autre', L('Other', 'Autre')]];
export const AVANCE_MODES = [['especes', L('Cash', 'Espèces')], ['virement', L('Transfer', 'Virement')], ['carte', L('Card', 'Carte')], ['cheque', L('Cheque', 'Chèque')]];

export const EMPTY_TRIP = { truck: '', chauffeur: '', remorque: '', depart: '', arrivee: '', dateDepart: '', dateArrivee: '', kmCamion: 0, kmClient: 0, avance: 0, avanceMode: 'especes', depensesChauffeur: 0, note: '', zone: '' };
/**
 * Trajets reçus du serveur (camion / chauffeur peuplés) → identifiants pour le formulaire.
 * Un ancien dossier sans trajet mais avec un en-tête (villes, dates, camion…) est repris en un trajet : il est enregistré ainsi à la prochaine modification.
 */
export const tripsFromRow = (list, row = {}) => {
  if (list?.length) return list.map(({ _id, ...t }) => ({ ...EMPTY_TRIP, ...t, truck: idOf(t.truck), chauffeur: idOf(t.chauffeur) }));
  const legacy = row.villeCharge || row.villeDecharge || row.dateChargement || row.distance || row.truck || row.chauffeur;
  if (!legacy) return [];
  return [{ ...EMPTY_TRIP, depart: row.villeCharge || '', arrivee: row.villeDecharge || '', dateDepart: row.dateChargement || '', dateArrivee: row.dateDechargement || '',
    kmClient: row.distance || 0, truck: idOf(row.truck), chauffeur: idOf(row.chauffeur), remorque: row.remorque || '' }];
};
/** Trajet suivant : repart de l'arrivée du précédent avec le même camion, la même remorque et le même chauffeur. */
const nextTrip = (prev) => (prev ? { ...EMPTY_TRIP, truck: prev.truck, chauffeur: prev.chauffeur, remorque: prev.remorque, depart: prev.arrivee, dateDepart: prev.dateArrivee } : { ...EMPTY_TRIP });

function Field({ label, children }) {
  return <label className="field trip-field"><span>{label}</span>{children}</label>;
}

/** sub : mission sous-traitée — pas de camion, chauffeur ni remorque à nous, seulement le parcours et les km. */
export function TripsEditor({ value, onChange, sub = false }) {
  const list = value || [];
  const drivers = useOptions(REFS.chauffeurs.url) || [];
  const upd = (i, k, v) => onChange(list.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  // Choisir le camion reprend le chauffeur qui lui est affecté (RH), sans le ressaisir.
  const pickTruck = (i, truck) => {
    const assigned = drivers.find((d) => truck && idOf(d.truck) === truck);
    onChange(list.map((t, j) => (j === i ? { ...t, truck, chauffeur: assigned ? assigned._id : t.chauffeur } : t)));
  };
  return (
    <div className="op-lines" translate="no">
      <div className="op-lines-head"><strong>{L('Route and deplacement — trips from A to B, advances and expenses', 'Parcours et déplacement — trajets du point A au point B, avances et dépenses')}</strong><span className="muted small">{L('Loading, unloading, dates, km, truck and driver are entered here only. Add a trip for each leg (e.g. 1 truck national + 1 international).', 'Chargement, déchargement, dates, km, camion et chauffeur se saisissent uniquement ici. Un trajet par étape (ex. 1 camion national + 1 international).')} {L('Once the dossier is saved, send each driver his phone code from the dossier page.', "Une fois le dossier enregistré, envoyez à chaque chauffeur son code téléphone depuis la page du dossier.")}</span></div>
      {list.map((t, i) => (
        <div className="trip-card" key={i}>
          <div className="trip-card-head"><strong>{L('Trip', 'Trajet')} {i + 1}</strong><button type="button" className="icon-btn danger" aria-label={L('Remove trip', 'Retirer le trajet')} onClick={() => onChange(list.filter((_, j) => j !== i))}><Trash2 size={16} /></button></div>
          <div className="trip-grid">
            <Field label={L('Loading (from A)', 'Chargement (départ A)')}><input value={t.depart} onChange={(e) => upd(i, 'depart', e.target.value)} /></Field>
            <Field label={L('Unloading (to B)', 'Déchargement (arrivée B)')}><input value={t.arrivee} placeholder={!sub && t.zone === 'maroc' ? L('Tanger Med, set when the driver arrives', 'Tanger Med, mis à l’arrivée du chauffeur') : ''} onChange={(e) => upd(i, 'arrivee', e.target.value)} /></Field>
            <Field label={L('Loading / departure date', 'Date de chargement / départ')}><input type="date" value={t.dateDepart} onChange={(e) => upd(i, 'dateDepart', e.target.value)} /></Field>
            <Field label={L('Unloading / arrival date', 'Date de déchargement / arrivée')}><input type="date" value={t.dateArrivee} onChange={(e) => upd(i, 'dateArrivee', e.target.value)} /></Field>
            {!sub && <>
              <Field label={L('Truck', 'Camion')}><RefSelect url={REFS.trucks.url} label={REFS.trucks.label} value={t.truck} onChange={(v) => pickTruck(i, v)} empty="—" /></Field>
              <Field label={L('Driver', 'Chauffeur')}><RefSelect url={REFS.chauffeurs.url} label={REFS.chauffeurs.label} value={t.chauffeur} onChange={(v) => upd(i, 'chauffeur', v)} empty="—" /></Field>
              <Field label={L('Driver type', 'Type de chauffeur')}><select value={t.zone || ''} onChange={(e) => upd(i, 'zone', e.target.value)}><option value="">{`${L('Automatic', 'Automatique')} : ${TYPE_LABEL[typeTrajet({ ...t, zone: '' })]}`}</option>{Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
              <Field label={L('Trailer', 'Remorque')}><input value={t.remorque} onChange={(e) => upd(i, 'remorque', e.target.value)} /></Field>
              <Field label="km camion"><NumInput value={t.kmCamion} onChange={(v) => upd(i, 'kmCamion', v)} suffix="km" aria-label="km camion" /></Field>
            </>}
            <Field label={L('km billed to client', 'km client (facturés)')}><NumInput value={t.kmClient} onChange={(v) => upd(i, 'kmClient', v)} suffix="km" aria-label="km client" /></Field>
            {!sub && <>
              <Field label={L('Advance to driver', 'Avance au chauffeur')}><NumInput value={t.avance} onChange={(v) => upd(i, 'avance', v)} suffix="DHS" aria-label="avance" /></Field>
              <Field label={L('Advance paid by', 'Avance payée par')}><select value={t.avanceMode} onChange={(e) => upd(i, 'avanceMode', e.target.value)}>{AVANCE_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
              <Field label={L('Driver expenses (route costs)', 'Dépenses du chauffeur (frais de route)')}><NumInput value={t.depensesChauffeur} onChange={(v) => upd(i, 'depensesChauffeur', v)} suffix="DHS" aria-label="dépenses" /></Field>
            </>}
          </div>
        </div>
      ))}
      <div><button type="button" className="chip-btn" onClick={() => onChange([...list, nextTrip(list[list.length - 1])])}><Plus size={13} /> {L('Add a trip', 'Ajouter un trajet')}</button>
        {list.length > 0 && <span className="muted small" style={{ marginLeft: 8 }}>{L('The new trip reuses the truck, trailer and driver of the previous one.', 'Le nouveau trajet reprend le camion, la remorque et le chauffeur du précédent.')}</span>}</div>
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
