// Bureau : suivi du jour des chauffeurs — une carte par chauffeur (service, km, gasoil, frais, avance restante, urgences, messages).
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Banknote, Phone, Fuel, Wallet, Camera, AlertTriangle, MessageSquare, RefreshCw } from 'lucide-react';
import { api, getToken, DEMO } from '../api.js';
import { Spinner, useToast } from '../components.jsx';
import { Pill } from '../crud.jsx';
import { n2, fmtDate, L } from '../format.js';

const REFRESH_MS = 30000;
const ETAT = {
  en_service: ['pos', L('On duty', 'En service')], actif: ['pos', L('Active', 'Actif')],
  termine: ['', L('Shift ended', 'Service terminé')], absent: ['warn', L('No news today', 'Aucune nouvelle')],
};
const todayIso = () => new Date().toISOString().slice(0, 10);

function Card({ c, onOpen }) {
  const [tone, label] = ETAT[c.etat] || ['', c.etat || ''];
  const sos = (c.urgences || []).length > 0;
  return (
    <div className={`card suivi-card${sos ? ' suivi-sos' : ''}`} role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="suivi-head">
        <div><strong>{c.employe.nom}</strong><div className="muted small">{c.truck || L('no truck', 'sans camion')}{c.dossiers?.[0] ? ` · ${c.dossiers.map((d) => d.ref).join(', ')}` : ''}</div></div>
        <Pill tone={tone}>{label}</Pill>
      </div>
      {sos && (c.urgences || []).map((u) => (
        <div key={u._id} className="suivi-alert"><AlertTriangle size={16} /> {u.heure} — <strong>{u.genre}</strong> {u.roule ? L('(can still drive)', '(peut rouler)') : L('(IMMOBILISED)', '(IMMOBILISÉ)')}{u.note ? ` · ${u.note}` : ''}</div>
      ))}
      <div className="suivi-grid">
        <div><span className="suivi-lab">{L('Started', 'Début')}</span><b>{c.debutHeure || '—'}</b></div>
        <div><span className="suivi-lab">{L('Km start → last', 'Km début → dernier')}</span><b>{c.kmDebut ? `${Math.round(c.kmDebut).toLocaleString('fr-FR')} → ${Math.round(c.kmDernier).toLocaleString('fr-FR')}` : '—'}</b></div>
        <div><span className="suivi-lab"><Fuel size={14} />{L('Diesel', 'Gasoil')}</span><b>{c.litres ? `${n2(c.litres)} L` : '—'}</b></div>
        <div><span className="suivi-lab"><Wallet size={14} />{L('Expenses', 'Frais')}</span><b>{n2(c.frais)} MAD{c.fraisEur ? ` + ${n2(c.fraisEur)} €` : ''}</b></div>
        <div><span className="suivi-lab"><Banknote size={14} />{L('Advance left', 'Avance restante')}</span><b className={c.reste < 0 ? 'neg' : ''}>{c.avance ? `${n2(c.reste)} / ${n2(c.avance)}` : '—'}</b></div>
        <div><span className="suivi-lab"><Camera size={14} />Photos</span><b>{c.photos}</b></div>
      </div>
      {(c.messages || []).map((m, i) => <div key={i} className="suivi-msg"><MessageSquare size={14} /> {m.heure} — {m.texte}</div>)}
      <div className="suivi-foot muted small">
        <span className="suivi-more">{L('Open the day ›', 'Voir la journée ›')}</span>
        {c.derniere ? `${L('Last sign of life', 'Dernier signe')} ${c.derniere.heure}` : L('Nothing received today', 'Rien reçu aujourd’hui')} · {c.releves} {L('entries', 'relevés')}
        {c.aValider > 0 && <Pill tone="warn">{c.aValider} {L('to validate', 'à valider')}</Pill>}
        {c.employe.telephone && <a className="row-link suivi-tel" onClick={(e) => e.stopPropagation()} href={`tel:${c.employe.telephone}`}><Phone size={13} /> {c.employe.telephone}</a>}
      </div>
    </div>
  );
}


function Thumb({ log, n, onOpen }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true, made = '';
    if (DEMO) { setUrl(`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='480' height='480'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#1e3a8a'/><stop offset='1' stop-color='#22d3ee'/></linearGradient></defs><rect width='480' height='480' fill='url(#g)'/><text x='240' y='250' font-size='34' fill='white' text-anchor='middle' font-family='sans-serif'>Photo démo ${n + 1}</text></svg>`)}`); return undefined; }
    fetch(`/api/driver-logs/${log._id}/photos/${n}`, { headers: { Authorization: `Bearer ${getToken()}` } })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('photo'))))
      .then((b) => { made = URL.createObjectURL(b); if (live) setUrl(made); }).catch(() => {});
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [log._id, n]);
  return url ? <button type="button" className="suivi-thumb" onClick={() => onOpen(url)}><img src={url} alt={L('Driver photo', 'Photo du chauffeur')} /></button> : <div className="suivi-thumb suivi-thumb-wait"><Spinner /></div>;
}

function Entry({ l, labelOf, summary, canWrite, onValidate, onOpenPhoto }) {
  const bits = [l.km ? `${Math.round(l.km)} km` : '', l.type === 'plein' ? `${n2(l.litres)} L ${l.produit}${l.montant ? ` · ${n2(l.montant)} MAD` : ''}` : '', l.type === 'evenement' && l.montant ? `${n2(l.montant)} ${String(l.data?.devise).toLowerCase() === 'eur' ? '€' : 'MAD'}` : '',
    l.reservoir ? `${L('tank', 'réservoir')} ${l.reservoir} %` : '', summary(l.data)].filter(Boolean).join(' · ');
  return (
    <div className="suivi-entry">
      <div className="suivi-time">{l.heure || '—'}</div>
      <div className="suivi-body">
        <div className="suivi-title"><strong>{labelOf(l)}</strong> {l.mission?.ref && <span className="muted small">{l.mission.ref}</span>}
          {l.valide ? <Pill tone="pos">{L('Validated', 'Validé')}</Pill> : canWrite && (l.type === 'plein' || l.action === 'frais') ? <button className="btn" onClick={() => onValidate(l)}>{L('Validate', 'Valider')}</button> : null}</div>
        {bits && <div>{bits}</div>}
        {l.note && <div className="suivi-note">“{l.note}”</div>}
        {l.type === 'controle' && <div className="muted small">{['authorisations', 'cmr', 'ma', 'tryptique'].map((k) => `${l.checklist?.[k] ? '✔' : '✘'} ${k}`).join('  ')}</div>}
        {l.photos.length > 0 && <div className="suivi-thumbs">{l.photos.map((_, i) => <Thumb key={i} log={l} n={i} onOpen={onOpenPhoto} />)}</div>}
      </div>
    </div>
  );
}

/** Page complète d'un chauffeur pour un jour : résumé, puis chronologie de tout ce qu'il a envoyé, avec photos en grand. */
export function DriverDayPage({ labelOf, summary, canWrite }) {
  const { emp } = useParams(); const [qs, setQs] = useSearchParams(); const toast = useToast();
  const date = qs.get('date') || todayIso();
  const [logs, setLogs] = useState(null); const [card, setCard] = useState(null); const [big, setBig] = useState('');
  const load = useCallback(async () => {
    try {
      const [l, s] = await Promise.all([api(`/driver-logs?employe=${emp}&from=${date}&to=${date}`), api(`/driver-suivi?date=${date}`)]);
      setLogs(l.items.slice().reverse()); setCard(s.items.find((i) => i.employe._id === emp) || null);
    } catch (e) { toast(e.message, 'err'); }
  }, [emp, date, toast]);
  useEffect(() => { setLogs(null); load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, [load]);
  const validate = async (l) => {
    if (!window.confirm(l.type === 'plein' ? L('Validate this fill-up? It will be booked as diesel for the truck.', 'Valider ce plein ? Il sera enregistré en gasoil pour le camion.') : L('Validate this expense? It will be added to the dossier costs.', 'Valider ce frais ? Il sera ajouté aux coûts du dossier.'))) return;
    try { await api(`/driver-logs/${l._id}/valider`, { method: 'POST' }); toast(L('Validated', 'Validé')); await load(); } catch (e) { toast(e.message, 'err'); }
  };
  const [tone, label] = (card && ETAT[card.etat]) || ['', card?.etat || ''];
  return (
    <div className="suivi-page">
      <Link className="row-link" to="/application-chauffeurs"><ArrowLeft size={15} /> {L('All drivers', 'Tous les chauffeurs')}</Link>
      <div className="page-head"><div><h1>{card?.employe.nom || L('Driver', 'Chauffeur')} {card && <Pill tone={tone}>{label}</Pill>}</h1>
        <p className="muted">{[card?.truck, card?.dossiers.map((d) => `${d.ref} · ${d.client}`).join(', '), fmtDate(date)].filter(Boolean).join(' — ')}</p></div>
        <div className="head-actions"><input type="date" value={date} max={todayIso()} onChange={(e) => e.target.value && setQs({ date: e.target.value })} />{card?.employe.telephone && <a className="btn" href={`tel:${card.employe.telephone}`}><Phone size={15} /> {card.employe.telephone}</a>}</div></div>
      {card && (
        <div className="kpi-row">
          {[[L('Started', 'Début'), card.debutHeure || '—'], [L('Km', 'Km'), card.kmDebut ? `${Math.round(card.kmDebut).toLocaleString('fr-FR')} → ${Math.round(card.kmDernier).toLocaleString('fr-FR')}` : '—'], [L('Diesel', 'Gasoil'), card.litres ? `${n2(card.litres)} L` : '—'],
            [L('Expenses', 'Frais'), `${n2(card.frais)} MAD`], [L('Advance left', 'Avance restante'), card.avance ? `${n2(card.reste)} / ${n2(card.avance)}` : '—', card.reste < 0 ? 'neg' : ''], ['Photos', card.photos], [L('Emergencies', 'Urgences'), card.urgences.length, card.urgences.length ? 'neg' : '']].map(([lab, v, t]) => (
            <div key={lab} className={`card kpi ${t || ''}`}><span className="muted small">{lab}</span><strong>{v}</strong></div>))}
        </div>
      )}
      <div className="card suivi-daycard">
        {!logs ? <div className="center"><Spinner /></div> : !logs.length ? <p className="muted">{L('Nothing received that day.', 'Rien reçu ce jour-là.')}</p>
          : <div className="suivi-timeline">{logs.map((l) => <Entry key={l._id} l={l} labelOf={labelOf} summary={summary} canWrite={canWrite} onValidate={validate} onOpenPhoto={setBig} />)}</div>}
      </div>
      {big && <div className="suivi-lightbox" onClick={() => setBig('')} role="presentation"><img src={big} alt={L('Driver photo', 'Photo du chauffeur')} /></div>}
    </div>
  );
}

export default function DriverSuivi({ onOpenLogs }) {
  const toast = useToast();
  const [date, setDate] = useState(todayIso()); const [data, setData] = useState(null); const nav = useNavigate();
  const load = useCallback(async () => {
    try { setData(await api(`/driver-suivi?date=${date}`)); } catch (e) { toast(e.message, 'err'); }
  }, [date, toast]);
  useEffect(() => { setData(null); load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, [load]);
  const k = data?.kpis || {}; const items = data?.items || [];
  return (
    <div className="suivi-page">
      <div className="page-head"><div><h1>{L('Driver follow-up', 'Suivi des chauffeurs')}</h1><p className="muted">{L('What each driver did today — refreshed every 30 s', 'Ce que chaque chauffeur a fait aujourd’hui — mis à jour toutes les 30 s')}</p></div>
        <div className="head-actions"><input type="date" value={date} max={todayIso()} onChange={(e) => e.target.value && setDate(e.target.value)} /><button className="btn" onClick={load}><RefreshCw size={15} /></button></div></div>
      {!data ? <div className="center"><Spinner /></div> : (
        <>
          <div className="kpi-row">
            {[[L('Drivers', 'Chauffeurs'), k.chauffeurs], [L('On duty', 'En service'), k.enService], [L('No news', 'Sans nouvelle'), k.absents, k.absents ? 'warn' : ''], [L('Emergencies', 'Urgences'), k.urgences, k.urgences ? 'neg' : ''],
              [L('To validate', 'À valider'), k.aValider, k.aValider ? 'warn' : ''], [L('Diesel (L)', 'Gasoil (L)'), n2(k.litres)], [L('Expenses (MAD)', 'Frais (MAD)'), n2(k.frais)]].map(([lab, v, tone]) => (
              <div key={lab} className={`card kpi ${tone || ''}`}><span className="muted small">{lab}</span><strong>{v}</strong></div>))}
          </div>
          {k.aValider > 0 && onOpenLogs && <p><button className="btn primary" onClick={onOpenLogs}>{L('Review and validate entries', 'Voir et valider les relevés')}</button></p>}
          {!items.length ? <p className="muted">{L('No driver yet. Create a "Driver" user linked to an employee.', 'Aucun chauffeur. Créez un utilisateur « Chauffeur » lié à un employé.')}</p>
            : <div className="suivi-list">{items.map((c) => <Card key={c.employe._id} c={c} onOpen={() => nav(`/application-chauffeurs/${c.employe._id}?date=${date}`)} />)}</div>}
        </>
      )}
    </div>
  );
}
