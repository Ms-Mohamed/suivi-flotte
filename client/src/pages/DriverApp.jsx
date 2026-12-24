// Application chauffeurs (rôle « chauffeur », écran mobile) et sa page de suivi au bureau (« Application drivers »).
import React, { useCallback, useEffect, useState } from 'react';
import { Truck, LogOut, Play, Square, ClipboardCheck, Fuel, FileText, Camera, CheckCircle2, Image } from 'lucide-react';
import { api, upload, getToken } from '../api.js';
import { useApp } from '../App.jsx';
import LangToggle from '../LangToggle.jsx';
import ThemeToggle from '../ThemeToggle.jsx';
import { Modal, NumInput, Spinner, useToast } from '../components.jsx';
import { Pill } from '../crud.jsx';
import { n2, fmtDate, L } from '../format.js';
import { ReportPage } from './common.jsx';
import { MAX_UPLOAD, SubTabs } from './shared.jsx';
import DriverSuivi from './DriverSuivi.jsx';
import DriverPay from './DriverPay.jsx';
import { DriverDayPage } from './DriverDay.jsx';
import { photoLabel } from './driverDescribe.js';
import { estDepense } from '../../../shared/depense.js';

export const LOG_TYPES = {
  debut: [L('Start of shift', 'Début de service'), Play], fin: [L('End of shift', 'Fin de service'), Square], controle: [L('Truck / trailer check', 'Contrôle camion / remorque'), ClipboardCheck],
  plein: [L('Diesel / AdBlue fill-up', 'Plein gasoil / AdBlue'), Fuel], document: [L('Document (CMR, loading…)', 'Document (CMR, chargement…)'), FileText],
};
/** Types vus au bureau : ceux du chauffeur + les événements envoyés par l'application mobile (passation, urgence, frais, message…). */
const OFFICE_TYPES = { ...LOG_TYPES, evenement: [L('Event (handover, emergency, expense, message…)', 'Événement (passation, urgence, frais, message…)'), FileText] };
const ACTIONS = {
  arrivee: L('Arrived', 'Arrivée'), rapport: L('End-of-day report', 'Rapport de fin de journée'), port: L('At the port', 'Arrivée au port'), client_arr: L('Arrived at client', 'Arrivée chez le client'), client_dep: L('Left client (signed CMR)', 'Départ du client (CMR signé)'),
  client_charge: L('Left client (loaded)', 'Départ du client (chargé)'), bateau: L('Ferry', 'Bateau'), douane_arr: L('At customs', 'Arrivée à la douane'), douane_dep: L('Customs cleared', 'Douane passée'), poids: L('Weighing', 'Pesée'), reservoir: L('Tank level', 'Niveau réservoir'),
  passation: L('Trailer handover', 'Passation remorque'), remorque: L('Trailer photo', 'Photo remorque'), camion: L('Truck photo', 'Photo camion'), frais: L('Expense', 'Frais'), deplacement: L('Travel without the truck', 'Déplacement sans camion'), sos: L('Emergency', 'Urgence'), message: 'Message',
};
const dataSummary = (d) => Object.entries(d || {}).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join('/') : String(v)}`).join(', ');
const CHECKS = [['authorisations', L('Authorisations', 'Autorisations')], ['cmr', 'CMR'], ['ma', 'MA'], ['tryptique', L('Tryptic', 'Triptyque')]];
const MOMENTS = [['', '—'], ['depart', L('Departure', 'Départ')], ['pause', L('Break', 'Pause')], ['changement', L('Driver change', 'Changement de chauffeur')]];
const MAX_PHOTOS = 10;

function LogForm({ type, me, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ km: 0, reservoir: 0, litres: 0, montant: 0, produit: 'diesel', moment: '', mission: '', remorque: '', note: '', checklist: {} });
  const [photos, setPhotos] = useState([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const addPhotos = (files) => {
    const ok = [...files].filter((p) => p.size <= MAX_UPLOAD);
    if (ok.length < files.length) toast(L('Photo too large (10 MB maximum)', 'Photo trop volumineuse (10 Mo maximum)'), 'err');
    setPhotos((p) => [...p, ...ok].slice(0, MAX_PHOTOS));
  };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const log = await api('/driver/logs', { method: 'POST', body: { ...f, type, mission: f.mission || null } });
      for (const p of photos) await upload(`/driver/logs/${log._id}/photos`, p);
      toast(L('Sent to the office', 'Envoyé au bureau')); onSaved();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const needKm = type === 'debut' || type === 'fin' || type === 'plein' || type === 'controle';
  return (
    <Modal title={LOG_TYPES[type][0]} onClose={onClose}>
      <form className="form driver-form" onSubmit={submit} translate="no">
        {needKm && <label className="field"><span>{L('Odometer (km)', 'Compteur (km)')}{type === 'debut' || type === 'fin' ? ' *' : ''}</span><NumInput value={f.km} onChange={(v) => set('km', v)} suffix="km" aria-label="km" /></label>}
        {(type === 'debut' || type === 'fin') && <label className="field"><span>{L('Tank level', 'Niveau du réservoir')} ({f.reservoir} %)</span><input type="range" min="0" max="100" step="5" value={f.reservoir} onChange={(e) => set('reservoir', Number(e.target.value))} /></label>}
        {type === 'debut' && <label className="field"><span>{L('Moment', 'Moment')}</span><select value={f.moment} onChange={(e) => set('moment', e.target.value)}>{MOMENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
        {(type === 'debut' || type === 'controle') && <label className="field"><span>{L('Trailer', 'Remorque')}</span><input value={f.remorque} onChange={(e) => set('remorque', e.target.value)} /></label>}
        {type === 'plein' && <>
          <label className="field"><span>{L('Product', 'Produit')}</span><select value={f.produit} onChange={(e) => set('produit', e.target.value)}><option value="diesel">Diesel</option><option value="adblue">AdBlue</option></select></label>
          <label className="field"><span>{L('Litres', 'Litres')} *</span><NumInput value={f.litres} onChange={(v) => set('litres', v)} suffix="L" aria-label="litres" /></label>
          <label className="field"><span>{L('Amount paid', 'Montant payé')}</span><NumInput value={f.montant} onChange={(v) => set('montant', v)} suffix="DHS" aria-label="montant" /></label>
        </>}
        {type === 'controle' && <div className="field"><span>{L('Papers on board', 'Papiers à bord')}</span>{CHECKS.map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={!!f.checklist[k]} onChange={(e) => set('checklist', { ...f.checklist, [k]: e.target.checked })} />{l}</label>)}</div>}
        {me.missions.length > 0 && <label className="field"><span>{L('Dossier', 'Dossier')}</span><select value={f.mission} onChange={(e) => set('mission', e.target.value)}><option value="">—</option>{me.missions.map((m) => <option key={m._id} value={m._id}>{m.ref} — {m.client}</option>)}</select></label>}
        <label className="field"><span>Note</span><textarea rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} /></label>
        <label className="btn driver-photo"><Camera size={18} />{L('Take / add photos', 'Prendre / ajouter des photos')} ({photos.length}/{MAX_PHOTOS})
          <input type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { addPhotos(e.target.files || []); e.target.value = ''; }} /></label>
        {err && <div className="form-error" role="alert">{err}</div>}
        <div className="modal-foot"><button type="button" className="btn" onClick={onClose}>{L('Cancel', 'Annuler')}</button><button className="btn primary" disabled={busy}>{busy ? L('Sending…', 'Envoi…') : L('Send', 'Envoyer')}</button></div>
      </form>
    </Modal>
  );
}

/** Écran du chauffeur connecté. */
export function DriverApp() {
  const { user, logout } = useApp();
  const toast = useToast();
  const [me, setMe] = useState(null); const [logs, setLogs] = useState([]); const [form, setForm] = useState(null);
  const load = useCallback(async () => {
    try { const [m, l] = await Promise.all([api('/driver/me'), api('/driver/logs')]); setMe(m); setLogs(l.items); } catch (e) { toast(e.message, 'err'); setMe(false); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="driver-app" translate="no">
      <header className="driver-head"><Truck size={22} /><div><strong>{user.nom}</strong><small>{me?.truck?.immatriculation || L('No truck assigned', 'Aucun camion attribué')}</small></div>
        <ThemeToggle className="icon-btn" iconOnly /><LangToggle className="btn driver-lang" /><button className="icon-btn" aria-label={L('Log out', 'Se déconnecter')} title={L('Log out', 'Se déconnecter')} onClick={logout}><LogOut size={18} /></button></header>
      {me === null ? <div className="center"><Spinner /></div> : me === false ? <p className="muted driver-pad">{L('Your account is not linked to a driver. Contact the office.', 'Votre compte n’est pas lié à un chauffeur. Contactez le bureau.')}</p> : (
        <main className="driver-pad">
          <div className="driver-actions">{Object.entries(LOG_TYPES).map(([k, [label, Icon]]) => <button key={k} className="driver-action" onClick={() => setForm(k)}><Icon size={26} /><span>{label}</span></button>)}</div>
          {me.missions.length > 0 && <section><h2>{L('My dossiers', 'Mes dossiers')}</h2>{me.missions.map((m) => <div key={m._id} className="card driver-card"><strong>{m.ref}</strong> · {m.client}{m.trajets.map((t, i) => <div key={i} className="muted small">{t.depart} → {t.arrivee} · {fmtDate(t.dateDepart)}</div>)}</div>)}</section>}
          <section><h2>{L('My last entries', 'Mes derniers relevés')}</h2>
            {!logs.length ? <p className="muted">{L('Nothing sent yet.', 'Rien envoyé pour le moment.')}</p> : logs.slice(0, 30).map((l) => (
              <div key={l._id} className="card driver-card"><strong>{LOG_TYPES[l.type]?.[0]}</strong> <span className="muted small">{fmtDate(l.date)} {l.heure}</span>
                <div className="small">{l.km ? `${n2(l.km)} km` : ''}{l.litres ? ` · ${n2(l.litres)} L ${l.produit}` : ''}{l.photos.length ? ` · ${l.photos.length} photo(s)` : ''} {l.valide && <Pill tone="pos">{L('Checked by office', 'Validé par le bureau')}</Pill>}</div></div>
            ))}</section>
        </main>
      )}
      {form && me && <LogForm type={form} me={me} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
    </div>
  );
}

function Photos({ log, onClose }) {
  const toast = useToast();
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    let live = true; const made = [];
    (async () => {
      for (let i = 0; i < log.photos.length; i++) {
        try {
          const res = await fetch(`/api/driver-logs/${log._id}/photos/${i}`, { headers: { Authorization: `Bearer ${getToken()}` } });
          if (!res.ok) throw new Error(L('Photo unavailable', 'Photo indisponible'));
          const u = URL.createObjectURL(await res.blob()); made.push(u); if (live) setUrls((x) => [...x, { u, name: photoLabel(log, i) }]);
        } catch (e) { toast(e.message, 'err'); }
      }
    })();
    return () => { live = false; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, [log, toast]);
  return (
    <Modal title={`${log.type === 'evenement' ? (ACTIONS[log.action] || log.action) : OFFICE_TYPES[log.type]?.[0]} — ${log.employe?.nom || ''} · ${fmtDate(log.date)}`} onClose={onClose} wide>
      <div className="photo-grid">{urls.map(({ u, name }) => <figure key={u}><img src={u} alt={name || L('Driver photo', 'Photo du chauffeur')} />{name && <figcaption>{name}</figcaption>}</figure>)}{urls.length < log.photos.length && <Spinner />}</div>
    </Modal>
  );
}

/** Bureau : relevés envoyés par les chauffeurs, photos, validation des pleins, fiche km. */
export function DriverLogsOffice() {
  const { user } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState('suivi'); const [photos, setPhotos] = useState(null); const [n, setN] = useState(0);
  const canWrite = user.role === 'admin' || user.role === 'saisie';
  const validate = async (l) => {
    if (!window.confirm(l.type === 'plein' ? L(`Validate this fill-up (${n2(l.litres)} L)? It will be booked as diesel for the truck.`, `Valider ce plein (${n2(l.litres)} L) ? Il sera enregistré en gasoil pour le camion.`) : L('Mark as checked?', 'Marquer comme vérifié ?'))) return;
    try { await api(`/driver-logs/${l._id}/valider`, { method: 'POST' }); toast(L('Validated', 'Validé')); setN((x) => x + 1); } catch (e) { toast(e.message, 'err'); }
  };
  const tabs = <SubTabs value={tab} onChange={setTab} items={[['suivi', L('Today', 'Suivi du jour')], ['releves', L('Entries', 'Relevés')], ['km', L('Km sheet', 'Fiche km')], ...(user.role === 'admin' ? [['paie', L('Driver pay', 'Paie chauffeurs')]] : [])]} />;
  if (tab === 'paie') return <DriverPay tabs={tabs} />;
  if (tab === 'suivi') return <DriverSuivi tabs={tabs} onOpenLogs={() => setTab('releves')} />;
  if (tab === 'km') {
    return (
      <ReportPage key="km" title={L('Application drivers — km sheet', 'Application chauffeurs — fiche km')} subtitle={L('Odometer at start and end of shift, per driver, truck and day', 'Compteur en début et fin de service, par chauffeur, camion et jour')} endpoint="/driver-logs/fiche-km" dateFrom tabs={tabs}
        columns={[{ label: 'Date', render: (r) => fmtDate(r.date) }, { label: L('Driver', 'Chauffeur'), key: 'chauffeur' }, { label: L('Truck', 'Camion'), key: 'truck' }, { label: L('Start km', 'km début'), align: 'r', render: (r) => n2(r.kmDebut) }, { label: L('End km', 'km fin'), align: 'r', render: (r) => n2(r.kmFin) }, { label: L('Distance', 'Distance'), align: 'r', render: (r) => n2(r.distance) }, { label: L('Tank start / end', 'Réservoir début / fin'), render: (r) => `${r.reservoirDebut ?? '—'} % / ${r.reservoirFin ?? '—'} %` }]}
        emptyText={L('No start/end of shift in this period.', 'Aucun début / fin de service sur la période.')} />
    );
  }
  return (
    <>
      <ReportPage key={`r${n}`} autoRefresh title={L('Application drivers', 'Application chauffeurs')} subtitle={L('What drivers send from their phone: start/end of shift, checks, fill-ups and photos', 'Ce que les chauffeurs envoient depuis leur téléphone : début / fin de service, contrôles, pleins et photos')} endpoint="/driver-logs" dateFrom tabs={tabs}
        filters={[{ key: 'employe', label: L('Driver', 'Chauffeur'), type: 'ref', ref: 'chauffeurs' }, { key: 'type', label: 'Type', options: Object.entries(OFFICE_TYPES).map(([k, [l]]) => [k, l]) }]}
        kpis={(d) => [{ label: L('Entries', 'Relevés'), value: d.kpis?.total ?? 0 }, { label: L('Fill-ups to validate', 'Pleins à valider'), value: d.kpis?.aValider ?? 0, tone: d.kpis?.aValider ? 'warn' : '' }, { label: 'Photos', value: d.kpis?.photos ?? 0 }]}
        columns={[{ label: 'Date', render: (r) => `${fmtDate(r.date)} ${r.heure || ''}` }, { label: L('Driver', 'Chauffeur'), render: (r) => r.employe?.nom }, { label: L('Truck', 'Camion'), render: (r) => r.truck?.immatriculation || '—' }, { label: 'Type', render: (r) => (r.type === 'evenement' ? (ACTIONS[r.action] || r.action) : OFFICE_TYPES[r.type]?.[0]) },
          { label: L('Details', 'Détails'), render: (r) => [r.km ? `${n2(r.km)} km` : '', r.type === 'plein' ? `${n2(r.litres)} L ${r.produit} · ${n2(r.montant)}` : '', r.reservoir ? `${L('tank', 'réservoir')} ${r.reservoir} %` : '', r.type === 'controle' ? CHECKS.filter(([k]) => r.checklist?.[k]).map(([, l]) => l).join(', ') : '', r.type !== 'evenement' && r.action ? (ACTIONS[r.action] || r.action) : '', estDepense(r) && r.montant ? n2(r.montant) : '', dataSummary(r.data), r.mission?.ref || '', r.note].filter(Boolean).join(' · ') },
          { label: 'Photos', render: (r) => (r.photos.length ? <button className="row-link" onClick={() => setPhotos(r)}><Image size={14} /> {r.photos.length}</button> : '—'), print: (r) => r.photos.length },
          { label: L('Status', 'État'), render: (r) => (r.valide ? <Pill tone="pos">{L('Validated', 'Validé')}</Pill> : canWrite ? <button className="btn" onClick={() => validate(r)}><CheckCircle2 size={14} />{L('Validate', 'Valider')}</button> : <Pill tone="warn">{L('To check', 'À vérifier')}</Pill>), print: (r) => (r.valide ? L('Validated', 'Validé') : '') }]}
        emptyText={L('Nothing received. Create a "Driver" user linked to an employee so they can log in on their phone.', 'Rien reçu. Créez un utilisateur « Chauffeur » lié à un employé pour qu’il se connecte depuis son téléphone.')} />
      {photos && <Photos log={photos} onClose={() => setPhotos(null)} />}
    </>
  );
}

/** Page complète d'un chauffeur (route /application-chauffeurs/:emp). */
export function DriverDayOffice() {
  const { user } = useApp();
  return <DriverDayPage canWrite={user.role === 'admin' || user.role === 'saisie'} />;
}
