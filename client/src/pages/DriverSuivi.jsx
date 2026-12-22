// Bureau : tableau de bord du jour des chauffeurs — une carte par chauffeur ; un clic ouvre sa page complète (DriverDay.jsx).
import { localDate } from '../../../shared/calc.js';
import React, { useCallback, useEffect, useState } from 'react';
import { useOnDriverActivity } from '../DriverActivity.jsx';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Camera, ChevronLeft, ChevronRight, ExternalLink, Fuel, MessageSquare, Phone, RefreshCw, Smartphone, Wallet } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import PairPhoneButton from './PairPhone.jsx';
import { Kpi, Spinner, useToast } from '../components.jsx';
import { Pill } from '../crud.jsx';
import { n2, L } from '../format.js';

const REFRESH_MS = 30000;
/** Adresse de l'application chauffeur (projet séparé) : VITE_DRIVER_APP_URL au build. Vide = bouton masqué. */
const DRIVER_APP_URL = import.meta.env.VITE_DRIVER_APP_URL || '';
const ETAT = {
  en_service: ['pos', L('On duty', 'En service')], actif: ['pos', L('Active', 'Actif')],
  termine: ['', L('Shift ended', 'Service terminé')], absent: ['warn', L('No news today', 'Aucune nouvelle')],
};
const todayIso = () => localDate();
const shiftDay = (iso, delta) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + delta); return d.toISOString().slice(0, 10); };
const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
const km = (v) => Math.round(v || 0).toLocaleString('fr-FR');

function Card({ c, onOpen, canPair }) {
  const [tone, label] = ETAT[c.etat] || ['', c.etat || ''];
  const urgences = c.urgences || [];
  const pct = c.avance ? Math.min(100, Math.round((c.frais / c.avance) * 100)) : 0;
  return (
    <div className={`card sb-card${urgences.length ? ' sos' : ''}`} role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="sb-head">
        <span className="dd-avatar">{initials(c.employe.nom)}</span>
        <div className="sb-name"><strong>{c.employe.nom}</strong><span className="muted">{c.truck || L('no truck', 'sans camion')}{c.dossiers?.[0] ? ` · ${c.dossiers.map((d) => d.ref).join(', ')}` : ''}</span></div>
        <Pill tone={tone}>{label}</Pill>
      </div>
      {urgences.map((u) => <div key={u._id} className="sb-alert"><AlertTriangle size={16} /><span>{u.heure} — <b>{u.genre}</b> {u.roule ? L('(can still drive)', '(peut rouler)') : L('(IMMOBILISED)', '(IMMOBILISÉ)')}{u.note ? ` · ${u.note}` : ''}</span></div>)}
      <div className="sb-stats">
        <div><span className="sb-lab">{L('Started', 'Début')}</span><b>{c.debutHeure || '—'}</b></div>
        <div><span className="sb-lab">{L('Km', 'Km')}</span><b>{c.kmDebut ? `${km(c.kmDernier - c.kmDebut)} km` : '—'}</b></div>
        <div><span className="sb-lab"><Fuel size={14} />{L('Diesel', 'Gasoil')}</span><b>{c.litres ? `${n2(c.litres)} L` : '—'}</b></div>
        <div><span className="sb-lab"><Wallet size={14} />{L('Expenses', 'Frais')}</span><b>{n2(c.frais)} MAD{c.fraisEur ? ` + ${n2(c.fraisEur)} €` : ''}</b></div>
        <div><span className="sb-lab"><Camera size={14} />Photos</span><b>{c.photos || 0}</b></div>
        <div><span className="sb-lab"><MessageSquare size={14} />{L('Entries', 'Relevés')}</span><b>{c.releves}</b></div>
      </div>
      {c.avance > 0 && <div><div className="dd-bar"><span className={c.reste < 0 ? 'over' : ''} style={{ width: `${pct}%` }} /></div><div className="sb-adv"><span>{L('Advance left', 'Avance restante')}</span><b className={c.reste < 0 ? 'neg' : ''}>{n2(c.reste)} / {n2(c.avance)} MAD</b></div></div>}
      {(c.messages || []).slice(-1).map((m, i) => <div key={i} className="sb-msg"><MessageSquare size={14} /> <span>{m.heure} — {m.texte}</span></div>)}
      <div className="sb-foot">
        <span className="muted">{c.derniere ? `${L('Last sign', 'Dernier signe')} ${c.derniere.heure}` : L('Nothing received', 'Rien reçu')}</span>
        {c.aValider > 0 && <Pill tone="warn">{c.aValider} {L('to validate', 'à valider')}</Pill>}
        {c.employe.telephone && <a className="row-link sb-tel" onClick={(e) => e.stopPropagation()} href={`tel:${c.employe.telephone}`}><Phone size={13} /> {c.employe.telephone}</a>}
        {canPair && <PairPhoneButton employe={c.employe._id} nom={c.employe.nom} canWrite />}
        <span className="sb-open">{L('Open the day', 'Voir la journée')} ›</span>
      </div>
    </div>
  );
}

export default function DriverSuivi({ tabs, onOpenLogs }) {
  const toast = useToast(); const nav = useNavigate(); const { user } = useApp(); const canPair = user.role === 'admin' || user.role === 'saisie';
  const [date, setDate] = useState(todayIso()); const [data, setData] = useState(null);
  const load = useCallback(async () => { try { setData(await api(`/driver-suivi?date=${date}`)); } catch (e) { toast(e.message, 'err'); } }, [date, toast]);
  useEffect(() => { setData(null); load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, [load]);
  useOnDriverActivity(load);
  const k = data?.kpis || {}; const items = data?.items || [];
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{L('Driver follow-up', 'Suivi des chauffeurs')}</h1><p className="muted">{L('What each driver did today — refreshed every 30 seconds', 'Ce que chaque chauffeur a fait — mis à jour toutes les 30 secondes')}</p></div>
        <div className="head-actions">{tabs}
          <div className="dd-datenav"><button className="icon-btn" onClick={() => setDate(shiftDay(date, -1))} aria-label={L('Previous day', 'Jour précédent')}><ChevronLeft size={18} /></button>
            <input type="date" value={date} max={todayIso()} onChange={(e) => e.target.value && setDate(e.target.value)} />
            <button className="icon-btn" disabled={date >= todayIso()} onClick={() => setDate(shiftDay(date, 1))} aria-label={L('Next day', 'Jour suivant')}><ChevronRight size={18} /></button></div>
          {DRIVER_APP_URL && <a className="btn" href={DRIVER_APP_URL} target="_blank" rel="noopener" title={DRIVER_APP_URL}><Smartphone size={15} /> {L('Phone app', 'Application mobile')} <ExternalLink size={13} /></a>}
          <button className="btn" onClick={load} aria-label={L('Refresh', 'Actualiser')}><RefreshCw size={15} /></button></div>
      </div>
      {!data ? <div className="center"><Spinner /></div> : (
        <>
          <section className="kpis sb-kpis">
            <Kpi label={L('Drivers', 'Chauffeurs')} value={k.chauffeurs ?? 0} sub={`${k.enService ?? 0} ${L('on duty', 'en service')}`} />
            <Kpi label={L('No news', 'Sans nouvelle')} value={k.absents ?? 0} tone={k.absents ? 'neg' : ''} />
            <Kpi label={L('Emergencies', 'Urgences')} value={k.urgences ?? 0} tone={k.urgences ? 'neg' : ''} />
            <Kpi label={L('To validate', 'À valider')} value={k.aValider ?? 0}>{k.aValider > 0 && onOpenLogs && <button className="chip-btn" onClick={onOpenLogs}>{L('Review', 'Voir la liste')}</button>}</Kpi>
            <Kpi label={L('Diesel', 'Gasoil')} value={`${n2(k.litres)} L`} sub={`${n2(k.frais)} MAD ${L('expenses', 'de frais')}`} />
          </section>
          {!items.length ? <div className="empty"><h3>{L('No driver yet', 'Aucun chauffeur')}</h3><p>{L('Create a "Driver" user linked to an employee.', 'Créez un utilisateur « Chauffeur » lié à un employé.')}</p></div>
            : <div className="sb-list">{items.map((c) => <Card key={c.employe._id} c={c} canPair={canPair} onOpen={() => nav(`/application-chauffeurs/${c.employe._id}?date=${date}`)} />)}</div>}
        </>
      )}
    </div>
  );
}
