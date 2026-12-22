import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Info } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Kpi, Delta, Plate, Spinner, Empty, useToast } from '../components.jsx';
import { L, dhs, n0, compact, tone, CUR_LABEL, mny0, monthLong, monthShort } from '../format.js';
import { SubTabs } from './shared.jsx';
import { LOCALE } from '../i18n/lang.js';
import OperationForm, { todayStr } from './OperationForm.jsx';

const addDays = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const short = (s) => new Date(`${s}T00:00:00Z`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '');
const NB = { semaine: 8, mois: 6 };   // nombre de périodes affichées
const shiftMonth = (s, n) => { const d = new Date(`${s.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };

export default function Weeks() {
  const { user } = useApp();
  const toast = useToast();
  const [date, setDate] = useState(todayStr());
  const [unit, setUnit] = useState('semaine');   // filtre : semaine ou mois
  const mois = unit === 'mois';
  const nb = NB[unit];
  const step = (dir) => setDate(mois ? shiftMonth(date, dir) : addDays(date, 7 * dir));
  const [d, setD] = useState(null);
  const [form, setForm] = useState(false);
  const [fx, setFx] = useState(true);   // répartir les charges fixes mensuelles sur les jours de la semaine
  const [trucks, setTrucks] = useState([]);
  const seq = useRef(0);
  const load = () => { const id = ++seq.current; return api(`/reports/semaines?date=${date}&nb=${nb}&unit=${unit}`).then((x) => { if (id === seq.current) setD(x); }).catch((e) => { if (id === seq.current) toast(e.message, 'err'); }); };
  useEffect(() => { setD(null); load(); }, [date, unit]); // eslint-disable-line
  useEffect(() => { api('/trucks').then(setTrucks).catch(() => {}); }, []);

  const val = (c) => (c ? (fx ? c.netComplet : c.net) : 0);
  const dep = (c) => (c ? c.B + (fx ? c.F : 0) : 0);
  const shown = (c) => !!c && (c.n > 0 || (fx && c.F > 0));
  const cur = d?.flotte[nb - 1], prev = d?.flotte[nb - 2];
  const periodLabel = (w) => (mois ? monthShort(w.mois) : short(w.debut));
  const sansFiche = d ? d.courante.filter((x) => x.fixesManquantes && x.n > 0) : [];
  const maxAbs = d ? Math.max(1, ...d.rows.flatMap((r) => r.cells.map((c) => Math.abs(val(c))))) : 1;
  const ranking = d ? [...d.courante].sort((a, b) => val(b) - val(a)) : [];
  const maxBar = Math.max(1, ...ranking.map((x) => Math.abs(val(x))));

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{mois ? 'Mois' : 'Semaines'}</h1><p className="muted">{mois ? 'Recettes et dépenses des voyages, mois par mois.' : 'Recettes et dépenses des voyages, semaine par semaine (du lundi au dimanche).'}</p></div>
        <div className="head-actions">
          <SubTabs value={unit} onChange={(u) => { setUnit(u); setDate(todayStr()); }} items={[['semaine', L('Week', 'Semaine')], ['mois', L('Month', 'Mois')]]} />
          <div className="monthpicker week-nav">
            <button className="icon-btn" onClick={() => step(-1)} aria-label={mois ? 'Mois précédent' : 'Semaine précédente'}><ChevronLeft size={18} /></button>
            <strong>{d ? `${mois ? monthLong(d.semaine.mois) : `Semaine ${d.semaine.semaine} · ${short(d.semaine.debut)} – ${short(d.semaine.fin)}`}${d.semaine.debut <= todayStr() && todayStr() <= d.semaine.fin ? ' (en cours)' : ''}` : '…'}</strong>
            <button className="icon-btn" onClick={() => step(1)} aria-label={mois ? 'Mois suivant' : 'Semaine suivante'}><ChevronRight size={18} /></button>
            <button className="chip-btn" onClick={() => setDate(todayStr())}>{mois ? 'Ce mois' : 'Cette semaine'}</button>
          </div>
          {user.role !== 'lecture' && <button className="btn primary" onClick={() => setForm(true)}><Plus size={18} />Nouvelle opération</button>}
        </div>
      </div>
      <div className="alert info"><Info size={18} /><div style={{ flex: 1 }}>
        {fx ? <>Résultat de la semaine = <strong>recettes − dépenses des voyages − charges fixes réparties</strong> (crédit-bail, salaires, assurances, taxe, amortissement du mois ÷ nombre de jours). C’est un résultat <strong>avant impôt</strong>.</>
          : <>Solde des <strong>voyages seulement</strong> : les charges fixes ne sont pas déduites, ce n’est donc pas le résultat net.</>}
        <label className="check" style={{ marginTop: 8 }}><input type="checkbox" checked={fx} onChange={(e) => setFx(e.target.checked)} />Répartir les charges fixes sur les semaines</label></div></div>
      {fx && sansFiche.length > 0 && <div className="alert warn"><Info size={18} /><div><strong>Charges fixes manquantes</strong> pour {sansFiche.map((x) => x.truck.immatriculation).join(', ')} : la fiche mensuelle correspondante n’est pas saisie, leur résultat est donc surévalué.</div></div>}
      {!d ? <div className="center"><Spinner /></div> : d.flotte.every((w) => w.n === 0) ? (
        <Empty title={`Aucune opération sur ces ${nb} ${mois ? 'mois' : 'semaines'}`}>Saisissez vos voyages avec « Nouvelle opération » pour alimenter ce tableau de bord.</Empty>
      ) : (
        <>
          <section className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
            <Kpi label={mois ? 'Recettes du mois' : 'Recettes de la semaine'} value={dhs(cur.A)}><Delta current={cur.A} previous={prev.A} /></Kpi>
            <Kpi label={fx ? 'Dépenses (voyages + charges fixes)' : 'Dépenses des voyages'} value={dhs(dep(cur))}><Delta current={dep(cur)} previous={dep(prev)} invert /></Kpi>
            <Kpi accent label={fx ? 'Résultat avant impôt' : 'Solde des voyages'} value={dhs(val(cur))}><Delta current={val(cur)} previous={val(prev)} /></Kpi>
            <Kpi label="Km · lignes saisies" value={`${n0(cur.km)} km`}><span>{cur.n} ligne{cur.n > 1 ? 's' : ''}</span></Kpi>
          </section>
          <div className="grid-3-2">
            <section className="card">
              <div className="card-head"><h3>{mois ? `Flotte, ${nb} derniers mois` : `Flotte, ${nb} dernières semaines`}</h3></div>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={d.flotte.map((w) => ({ ...w, B: dep(w), label: mois ? monthShort(w.mois) : `S${w.semaine}` }))} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--mute)' }} />
                  <YAxis tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--mute)' }} width={56} />
                  <Tooltip cursor={{ fill: 'var(--hover)' }} formatter={(v) => dhs(v)} labelFormatter={(_, p) => (p?.[0] ? (mois ? monthLong(p[0].payload.mois) : `Semaine ${p[0].payload.semaine} · ${short(p[0].payload.debut)}`) : '')} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                  <Bar isAnimationActive={false} dataKey="A" name="Recettes" fill="#0e9f6e" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar isAnimationActive={false} dataKey="B" name={fx ? 'Dépenses + charges fixes' : 'Dépenses'} fill="#f5a524" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </section>
            <section className="card">
              <div className="card-head"><h3>{mois ? 'Camions ce mois' : 'Camions cette semaine'}</h3></div>
              <div className="rank">
                {ranking.map((x) => (
                  <div key={x.truck._id} className="bar-cell" style={{ justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
                    <Link to={`/camion/${x.truck._id}`}><Plate>{x.truck.immatriculation}</Plate></Link>
                    {shown(x) ? <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, justifyContent: 'flex-end' }}>
                      <i className={val(x) < 0 ? 'n' : ''} style={{ width: `${Math.max(4, (Math.abs(val(x)) / maxBar) * 90)}px` }} />
                      <b className={tone(val(x))}>{mny0(val(x))}</b></span> : <span className="muted small">aucune opération</span>}
                  </div>
                ))}
              </div>
            </section>
          </div>
          <section className="card">
            <div className="card-head"><h3>{`${fx ? 'Résultat avant impôt' : 'Solde des voyages'} par camion et par ${mois ? 'mois' : 'semaine'}`} ({CUR_LABEL})</h3></div>
            <div className="table-wrap">
              <table className="tbl heat">
                <thead><tr><th>Camion</th>{d.flotte.map((w) => <th key={w.debut} className="r" title={mois ? monthLong(w.mois) : `Semaine ${w.semaine}`}>{periodLabel(w)}</th>)}</tr></thead>
                <tbody>
                  {d.rows.map((r) => (
                    <tr key={r.truck._id}>
                      <td><Link to={`/camion/${r.truck._id}`}><Plate>{r.truck.immatriculation}</Plate></Link></td>
                      {r.cells.map((c, i) => {
                        const on = shown(c);
                        const a = on ? Math.min(0.5, (Math.abs(val(c)) / maxAbs) * 0.55 + 0.06) : 0;
                        return <td key={i} className={`r ${on ? tone(val(c)) : 'muted'}`} style={on ? { background: `${val(c) < 0 ? 'rgba(217,45,32,' : 'rgba(14,159,110,'}${a})` } : undefined}>
                          {on ? <Link to={`/operations?truck=${r.truck._id}&from=${d.starts[i]}&to=${d.ends[i]}`}>{mny0(val(c))}</Link> : '·'}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td>FLOTTE</td>{d.flotte.map((w) => <td key={w.debut} className={`r ${shown(w) ? tone(val(w)) : 'muted'}`}>{shown(w) ? mny0(val(w)) : '·'}</td>)}</tr></tfoot>
              </table>
            </div>
          </section>
        </>
      )}
      {form && <OperationForm trucks={trucks} initial={{ date: date > todayStr() ? todayStr() : date }} onClose={() => setForm(false)} onSaved={load} />}
    </div>
  );
}
