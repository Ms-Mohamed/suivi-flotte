// Bureau : page complète d'un chauffeur pour un jour — tout ce que l'application mobile a envoyé, lisible, filtrable et contrôlable.
import { localDate } from '../../../shared/calc.js';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Banknote, Camera, Check, CheckCheck, ChevronLeft, ChevronRight, ClipboardCheck, Clock, ExternalLink, FileText, Fuel, Gauge, MessageSquare, MessageSquarePlus, Phone, Route, Search, Send, Siren, Truck, Wallet, X } from 'lucide-react';
import { api } from '../api.js';
import { Kpi, Spinner, useToast } from '../components.jsx';
import { Pill } from '../crud.jsx';
import { n2, fmtDate, fmtDateTime, L } from '../format.js';
import { CATS, countByCat, describeLog, filterLogs, photoLabel } from './driverDescribe.js';
import { photoKey, usePhotos } from './driverPhotos.js';
import { estDepense } from '../../../shared/depense.js';

const ICONS = { Route, Fuel, Wallet, ClipboardCheck, FileText, Siren, MessageSquare };
import { useOnDriverActivity } from '../DriverActivity.jsx';
const REFRESH_MS = 30000;
const todayIso = () => localDate();
const shiftDay = (iso, delta) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + delta); return d.toISOString().slice(0, 10); };
const ETAT = { en_service: ['pos', L('On duty', 'En service')], actif: ['pos', L('Active', 'Actif')], termine: ['', L('Shift ended', 'Service terminé')], absent: ['warn', L('No news', 'Aucune nouvelle')] };
const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

function Lightbox({ items, index, onIndex, onClose }) {
  const it = items[index];
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') onIndex((index + 1) % items.length); if (e.key === 'ArrowLeft') onIndex((index - 1 + items.length) % items.length); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [index, items.length, onIndex, onClose]);
  if (!it) return null;
  return (
    <div className="dd-lightbox" role="dialog" aria-modal="true" onClick={onClose}>
      <button className="dd-lb-x" onClick={onClose} aria-label={L('Close', 'Fermer')}><X size={22} /></button>
      {items.length > 1 && <button className="dd-lb-nav l" onClick={(e) => { e.stopPropagation(); onIndex((index - 1 + items.length) % items.length); }} aria-label={L('Previous', 'Précédente')}><ChevronLeft size={28} /></button>}
      <figure onClick={(e) => e.stopPropagation()}><img src={it.url} alt={it.caption} /><figcaption>{it.caption} <span>{index + 1}/{items.length}</span></figcaption></figure>
      {items.length > 1 && <button className="dd-lb-nav r" onClick={(e) => { e.stopPropagation(); onIndex((index + 1) % items.length); }} aria-label={L('Next', 'Suivante')}><ChevronRight size={28} /></button>}
    </div>
  );
}

function Entry({ l, m, urls, canWrite, onValidate, onComment, onPhoto, busy }) {
  const Icon = ICONS[CATS[m.cat].icon]; const [open, setOpen] = useState(false); const [text, setText] = useState('');
  const send = async () => { if (!text.trim()) return; if (await onComment(l, text)) { setText(''); setOpen(false); } };
  return (
    <article className={`dd-entry tone-${CATS[m.cat].tone}${m.cat === 'sos' ? ' sos' : ''}`}>
      <div className="dd-rail"><span className="dd-dot"><Icon size={17} /></span></div>
      <div className="dd-card">
        <header className="dd-head">
          <div><div className="dd-time"><Clock size={13} /> {l.heure || '—'}</div><h3>{m.title}</h3></div>
          <div className="dd-pills">
            {l.mission?.ref && <Link className="pill info" to={`/dossier/${l.mission._id}`}>{l.mission.ref}</Link>}
            {l.valide ? <Pill tone="pos"><Check size={12} /> {m.needsValidation || l.type === 'plein' || estDepense(l) ? L('Validated', 'Validé') : L('Checked', 'Vu')}{l.validation?.par ? ` · ${l.validation.par}` : ''}</Pill> : m.needsValidation ? <Pill tone="warn">{L('To validate', 'À valider')}</Pill> : <Pill>{L('Received', 'Reçu')}</Pill>}
          </div>
        </header>
        {m.rows.length > 0 && <dl className="dd-rows">{m.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        {m.yesNo && <div className="dd-checks">{m.yesNo.map((c) => <span key={c.label} className={c.ok ? 'ok' : 'ko'}>{c.ok ? <Check size={13} /> : <X size={13} />} {c.label}</span>)}</div>}
        {l.photos.length > 0 && (
          <div className="dd-photos">{l.photos.map((_, i) => { const u = urls[photoKey(l._id, i)]; return u ? <button key={i} type="button" onClick={() => onPhoto(photoKey(l._id, i))} aria-label={`${L('Open photo', 'Ouvrir la photo')} ${photoLabel(l, i)}`.trim()}><img src={u} alt="" loading="lazy" />{photoLabel(l, i) && <span className="dd-ph-name">{photoLabel(l, i)}</span>}</button> : <div key={i} className="dd-ph-wait"><Spinner /></div>; })}</div>
        )}
        {m.links.length > 0 && <div className="dd-links">{m.links.map((k) => (k.kind === 'panne' ? <Link key={k.id} to="/pannes" className="dd-link"><Siren size={14} /> {L('Breakdown opened on the truck', 'Panne ouverte sur le camion')} <ExternalLink size={12} /></Link> : <span key={k.id} className="dd-link"><Fuel size={14} /> {L('Booked as a fuel purchase', 'Enregistré comme achat de gasoil')}</span>))}</div>}
        {(l.commentaires || []).length > 0 && <ul className="dd-comments">{l.commentaires.map((c, i) => <li key={i}><MessageSquare size={13} /><div><strong>{c.par}</strong> <span>{fmtDateTime(c.at)}</span><p>{c.texte}</p></div></li>)}</ul>}
        {canWrite && (
          <footer className="dd-actions">
            {!l.valide && <button className={`btn${m.needsValidation ? ' primary' : ''}`} disabled={busy} onClick={() => onValidate(l)}><Check size={15} /> {m.needsValidation ? L('Validate', 'Valider') : L('Mark as checked', 'Marquer comme vu')}</button>}
            <button className="btn" onClick={() => setOpen((o) => !o)}><MessageSquarePlus size={15} /> {L('Comment', 'Commenter')}</button>
          </footer>
        )}
        {open && (
          <div className="dd-compose"><textarea rows={2} maxLength={500} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={L('Note for the file (e.g. ticket unreadable, please resend)', 'Note au dossier (ex. ticket illisible, merci de renvoyer)')} />
            <button className="btn primary" disabled={!text.trim()} onClick={send}><Send size={15} /> {L('Add', 'Ajouter')}</button></div>
        )}
      </div>
    </article>
  );
}

export function DriverDayPage({ canWrite }) {
  const { emp } = useParams(); const [qs, setQs] = useSearchParams(); const toast = useToast();
  const date = qs.get('date') || todayIso();
  const [logs, setLogs] = useState(null); const [card, setCard] = useState(null); const [busy, setBusy] = useState(false);
  const [cats, setCats] = useState(new Set()); const [pending, setPending] = useState(false); const [withPhotos, setWithPhotos] = useState(false); const [query, setQuery] = useState('');
  const [lb, setLb] = useState(-1);
  const load = useCallback(async () => {
    try {
      const [l, s] = await Promise.all([api(`/driver-logs?employe=${emp}&from=${date}&to=${date}`), api(`/driver-suivi?date=${date}`)]);
      setLogs((l.items || []).slice().sort((a, b) => `${a.heure}${a.createdAt || ''}`.localeCompare(`${b.heure}${b.createdAt || ''}`)).reverse()); setCard((s.items || []).find((i) => i.employe._id === emp) || null);
    } catch (e) { toast(e.message, 'err'); }
  }, [emp, date, toast]);
  useEffect(() => { setLogs(null); load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, [load]);
  useOnDriverActivity(load);
  const urls = usePhotos(logs);
  const counts = useMemo(() => countByCat(logs || []), [logs]);
  const shown = useMemo(() => filterLogs(logs || [], { cats, onlyPending: pending, onlyPhotos: withPhotos, query }), [logs, cats, pending, withPhotos, query]);
  const wall = useMemo(() => (logs || []).flatMap((l) => l.photos.map((_, i) => ({ key: photoKey(l._id, i), caption: [l.heure, describeLog(l).title, photoLabel(l, i)].filter(Boolean).join(' · ') }))).filter((p) => urls[p.key]).map((p) => ({ ...p, url: urls[p.key] })), [logs, urls]);
  const toValidate = (logs || []).filter((l) => !l.valide && describeLog(l).needsValidation);
  const toggleCat = (c) => setCats((s) => { const n = new Set(s); n.has(c) ? n.delete(c) : n.add(c); return n; });
  const validate = async (l) => {
    const m = describeLog(l);
    if (m.needsValidation && !window.confirm(l.type === 'plein' ? L('Validate this fill-up? It will be booked as diesel for the truck.', 'Valider ce plein ? Il sera enregistré en gasoil pour le camion.') : L('Validate this expense? It will be added to the dossier costs.', 'Valider ce frais ? Il sera ajouté aux coûts du dossier.'))) return;
    setBusy(true);
    try { await api(`/driver-logs/${l._id}/valider`, { method: 'POST' }); toast(L('Validated', 'Validé')); await load(); } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const validateAll = async () => {
    if (!window.confirm(L(`Validate the ${toValidate.length} pending entries (fill-ups and expenses)?`, `Valider les ${toValidate.length} relevés en attente (pleins et frais) ?`))) return;
    setBusy(true); let ko = 0;
    for (const l of toValidate) { try { await api(`/driver-logs/${l._id}/valider`, { method: 'POST' }); } catch { ko += 1; } }
    setBusy(false); toast(ko ? L(`${ko} could not be validated`, `${ko} non validés`) : L('All validated', 'Tout est validé'), ko ? 'err' : undefined); await load();
  };
  const comment = async (l, texte) => {
    try { const r = await api(`/driver-logs/${l._id}/commentaire`, { method: 'POST', body: { texte } }); setLogs((all) => all.map((x) => (x._id === l._id ? { ...x, commentaires: r.commentaires } : x))); return true; }
    catch (e) { toast(e.message, 'err'); return false; }
  };
  const [tone, label] = (card && ETAT[card.etat]) || ['', ''];
  const spentPct = card?.avance ? Math.min(100, Math.round((card.frais / card.avance) * 100)) : 0;
  return (
    <div className="page dd-page">
      <Link className="dd-back" to="/application-chauffeurs"><ArrowLeft size={15} /> {L('All drivers', 'Tous les chauffeurs')}</Link>
      <div className="page-head">
        <div className="dd-who"><span className="dd-avatar">{initials(card?.employe.nom)}</span>
          <div><h1>{card?.employe.nom || L('Driver', 'Chauffeur')} {card && <Pill tone={tone}>{label}</Pill>}</h1>
            <p className="muted">{[card?.truck, card?.dossiers?.map((d) => `${d.ref} · ${d.client}`).join(', ')].filter(Boolean).join(' — ') || '—'}</p></div></div>
        <div className="head-actions">
          <div className="dd-datenav"><button className="icon-btn" onClick={() => setQs({ date: shiftDay(date, -1) })} aria-label={L('Previous day', 'Jour précédent')}><ChevronLeft size={18} /></button>
            <input type="date" value={date} max={todayIso()} onChange={(e) => e.target.value && setQs({ date: e.target.value })} />
            <button className="icon-btn" disabled={date >= todayIso()} onClick={() => setQs({ date: shiftDay(date, 1) })} aria-label={L('Next day', 'Jour suivant')}><ChevronRight size={18} /></button></div>
          {card?.employe.telephone && <a className="btn" href={`tel:${card.employe.telephone}`}><Phone size={15} /> {card.employe.telephone}</a>}
          {canWrite && toValidate.length > 0 && <button className="btn primary" disabled={busy} onClick={validateAll}><CheckCheck size={16} /> {L('Validate all', 'Tout valider')} ({toValidate.length})</button>}
        </div>
      </div>

      {card && (
        <section className="kpis dd-kpis">
          <Kpi label={L('Started', 'Début de journée')} value={card.debutHeure || '—'} sub={card.finHeure ? `${L('ended', 'fin')} ${card.finHeure}` : ''} />
          <Kpi label={L('Odometer', 'Compteur')} value={card.kmDebut ? `${Math.round(card.kmDernier - card.kmDebut).toLocaleString('fr-FR')} km` : '—'} sub={card.kmDebut ? `${Math.round(card.kmDebut).toLocaleString('fr-FR')} → ${Math.round(card.kmDernier).toLocaleString('fr-FR')}` : ''} />
          <Kpi label={L('Diesel', 'Gasoil')} value={card.litres ? `${n2(card.litres)} L` : '—'} sub={card.pleins ? `${card.pleins} ${L('fill-up(s)', 'plein(s)')}` : ''} />
          <Kpi label={L('Expenses', 'Frais')} value={`${n2(card.frais)} MAD`} tone={card.reste < 0 ? 'neg' : ''} sub={card.avance ? `${L('advance left', 'avance restante')} ${n2(card.reste)}` : ''} />
          <Kpi label={L('Emergencies', 'Urgences')} value={card.urgences.length} tone={card.urgences.length ? 'neg' : ''} sub={`${card.photos} photo(s)`} />
        </section>
      )}

      <div className="dd-layout">
        <main>
          <div className="dd-filters card">
            <div className="dd-chips">
              <button className={`dd-chip ${cats.size ? '' : 'on'}`} onClick={() => setCats(new Set())}>{L('All', 'Tout')} <b>{(logs || []).length}</b></button>
              {Object.entries(CATS).filter(([c]) => counts[c]).map(([c, v]) => { const Icon = ICONS[v.icon]; return <button key={c} className={`dd-chip ${cats.has(c) ? 'on' : ''}`} onClick={() => toggleCat(c)}><Icon size={14} /> {v.label()} <b>{counts[c]}</b></button>; })}
            </div>
            <div className="dd-tools">
              <label className="dd-search"><Search size={15} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L('Search in the day…', 'Rechercher dans la journée…')} /></label>
              <label className="check"><input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} /> {L('Not validated', 'Non validés')}</label>
              <label className="check"><input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} /> {L('With photos', 'Avec photos')}</label>
            </div>
          </div>
          {!logs ? <div className="center"><Spinner /></div> : !shown.length
            ? <div className="empty"><h3>{logs.length ? L('No entry matches these filters', 'Aucun relevé ne correspond aux filtres') : L('Nothing received that day', 'Rien reçu ce jour-là')}</h3><p>{logs.length ? L('Clear a filter to see more.', 'Retirez un filtre pour en voir plus.') : fmtDate(date)}</p></div>
            : <div className="dd-timeline">{shown.map((l) => <Entry key={l._id} l={l} m={describeLog(l)} urls={urls} canWrite={canWrite} busy={busy} onValidate={validate} onComment={comment} onPhoto={(k) => setLb(wall.findIndex((p) => p.key === k))} />)}</div>}
        </main>

        <aside className="dd-aside">
          <section className="card dd-box">
            <h3><Banknote size={16} /> {L('Money', 'Argent')}</h3>
            {card?.avance ? <><div className="dd-bar" role="img" aria-label={`${spentPct}%`}><span style={{ width: `${spentPct}%` }} className={card.reste < 0 ? 'over' : ''} /></div>
              <div className="dd-two"><span>{L('Advance', 'Avance')}</span><b>{n2(card.avance)} MAD</b></div><div className="dd-two"><span>{L('Spent', 'Dépensé')}</span><b>{n2(card.frais)} MAD</b></div>
              <div className="dd-two"><span>{L('Left', 'Reste')}</span><b className={card.reste < 0 ? 'neg' : 'pos'}>{n2(card.reste)} MAD</b></div></> : <p className="muted">{L('No advance on this dossier.', 'Aucune avance sur ce dossier.')}</p>}
            {card?.fraisEur > 0 && <div className="dd-two"><span>{L('Expenses in euros', 'Frais en euros')}</span><b>{n2(card.fraisEur)} €</b></div>}
          </section>
          <section className="card dd-box">
            <h3><Gauge size={16} /> {L('Day at a glance', 'La journée en bref')}</h3>
            <div className="dd-two"><span>{L('Entries', 'Relevés')}</span><b>{card?.releves ?? (logs || []).length}</b></div>
            <div className="dd-two"><span>{L('Last sign of life', 'Dernier signe')}</span><b>{card?.derniere?.heure || '—'}</b></div>
            <div className="dd-two"><span>{L('Messages', 'Messages')}</span><b>{counts.message || 0}</b></div>
            <div className="dd-two"><span>{L('To validate', 'À valider')}</span><b className={toValidate.length ? 'warn' : ''}>{toValidate.length}</b></div>
          </section>
          {card?.dossiers?.length > 0 && (
            <section className="card dd-box"><h3><Truck size={16} /> {L('Dossier', 'Dossier')}</h3>
              {card.dossiers.map((d) => <Link key={d._id} className="dd-dossier" to={`/dossier/${d._id}`}><strong>{d.ref}</strong><span>{d.client}</span><Pill>{d.statut}</Pill></Link>)}</section>
          )}
          <section className="card dd-box"><h3><Camera size={16} /> {L('Photos of the day', 'Photos de la journée')} <span className="muted">({wall.length})</span></h3>
            {wall.length ? <div className="dd-wall">{wall.map((p, i) => <button key={p.key} type="button" onClick={() => setLb(i)} aria-label={p.caption}><img src={p.url} alt="" loading="lazy" /></button>)}</div> : <p className="muted">{L('No photo yet.', 'Aucune photo pour le moment.')}</p>}</section>
        </aside>
      </div>
      {lb >= 0 && <Lightbox items={wall} index={Math.min(lb, wall.length - 1)} onIndex={setLb} onClose={() => setLb(-1)} />}
    </div>
  );
}
