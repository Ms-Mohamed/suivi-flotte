// Bureau : paie des chauffeurs — salaire mensuel + jours de déplacement (Maroc / étranger), corrigeables jour par jour.
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { api } from '../api.js';
import { Empty, Kpi, MonthPicker, Spinner, useToast } from '../components.jsx';
import { Pill } from '../crud.jsx';
import { fmtDate, L, mny, n2, todayStr } from '../format.js';
import { ZONE_LABEL } from './DossierParts.jsx';

const ZONES_JOUR = [...Object.entries(ZONE_LABEL), ['aucun', L('Not paid', 'Non payé')]];

function Jours({ item, onSet }) {
  const [date, setDate] = useState('');
  return (
    <div className="dp-detail">
      <div>
        <h4>{L('Days of the month', 'Jours du mois')}</h4>
        {!item.jours.length ? <p className="muted">{L('No day this month.', 'Aucun jour ce mois-ci.')}</p> : item.jours.map((j) => (
          <div key={j.date} className="dp-day"><span>{fmtDate(j.date)}</span><span className="muted small">{j.ref || '—'}</span>
            <select value={j.zone} disabled={item.verrouille} aria-label={fmtDate(j.date)} onChange={(e) => onSet(j.date, e.target.value)}>{ZONES_JOUR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            {j.corrige && !item.verrouille ? <button className="row-link small" onClick={() => onSet(j.date, '')}>{L('Back to automatic', 'Revenir à l’automatique')}</button> : <span />}</div>
        ))}
        {!item.verrouille && <div className="dp-add"><input type="date" value={date} aria-label={L('Day to add', 'Jour à ajouter')} onChange={(e) => setDate(e.target.value)} /><button className="btn sm" disabled={!date} onClick={() => { onSet(date, 'maroc'); setDate(''); }}>{L('Add a day', 'Ajouter un jour')}</button></div>}
      </div>
      <div>
        <h4>{L('Dossiers (whole trip)', 'Dossiers (voyage entier)')}</h4>
        {item.dossiers.map((d) => (
          <div key={d._id} className="dp-dossier"><Link to={`/dossier/${d._id}`}>{d.ref}</Link>
            <span>{d.maroc} {L('d. Morocco', 'j. Maroc')} · {d.etranger} {L('d. abroad', 'j. étranger')} · <b>{mny(d.mad)}</b></span>
            <span className="muted small">{L('Advance', 'Avance')} {mny(d.avance)} · {L('Expenses', 'Dépenses')} {mny(d.depenses)}{d.aRembourser > 0 ? <b className="neg"> · {L('to refund', 'à rembourser')} {mny(d.aRembourser)}</b> : ''}</span>
            {d.long && <Pill tone="warn">{L('More than 14 days: check the arrival date', 'Plus de 14 jours : vérifiez la date d’arrivée')}</Pill>}</div>
        ))}
      </div>
    </div>
  );
}

export default function DriverPay({ tabs }) {
  const toast = useToast();
  const [periode, setPeriode] = useState(todayStr().slice(0, 7)); const [data, setData] = useState(null); const [open, setOpen] = useState('');
  const load = useCallback(() => api(`/salaire-chauffeurs?periode=${periode}`).then(setData).catch((e) => { toast(e.message, 'err'); setData({ items: [] }); }), [periode, toast]);
  useEffect(() => { setData(null); load(); }, [load]);
  const setJour = async (employe, date, zone) => { try { await api('/salaire-chauffeurs/jours', { method: 'PUT', body: { employe, date, zone } }); toast(L('Day saved', 'Jour enregistré')); await load(); } catch (e) { toast(e.message, 'err'); } };
  const items = data?.items || [], t = data?.totaux || {}, tr = data?.tarifs || {};
  return (
    <div className="page" translate="no">
      <div className="page-head"><div><h1>{L('Driver pay', 'Paie chauffeurs')}</h1><p className="muted">{L(`Monthly salary + ${tr.jourMarocMad ?? 200} DH per day in Morocco or ${tr.jourEtrangerEur ?? 30} € per day abroad (ferry days included)`, `Salaire mensuel + ${tr.jourMarocMad ?? 200} DH par jour au Maroc ou ${tr.jourEtrangerEur ?? 30} € par jour à l’étranger (jours de bateau compris)`)}</p></div>
        <div className="head-actions">{tabs}<MonthPicker value={periode} onChange={setPeriode} /></div></div>
      {!data ? <div className="center"><Spinner /></div> : !items.length ? <Empty title={L('No driver', 'Aucun chauffeur')}>{L('Add drivers in HR with the position “Chauffeur”.', 'Ajoutez des chauffeurs dans RH avec le poste « Chauffeur ».')}</Empty> : (
        <>
          <section className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
            <Kpi label={L('Days in Morocco', 'Jours au Maroc')} value={t.maroc} /><Kpi label={L('Days abroad', 'Jours à l’étranger')} value={t.etranger} />
            <Kpi label={L('Day pay', 'Paie des jours')} value={mny(t.indemnites)} /><Kpi label={L('Salaries + days', 'Salaires + jours')} value={mny(t.total)} tone="pos" sub={t.aRembourser ? `${L('expenses to refund', 'frais à rembourser')} ${mny(t.aRembourser)}` : ''} /></section>
          <div className="card table-wrap" style={{ padding: 8 }}>
            <table className="tbl"><thead><tr><th>{L('Driver', 'Chauffeur')}</th><th className="r">{L('Monthly salary', 'Salaire mensuel')}</th><th className="r">{L('Morocco', 'Maroc')}</th><th className="r">{L('Abroad', 'Étranger')}</th><th className="r">{L('Day pay', 'Paie des jours')}</th><th className="r">Total</th><th className="r">{L('Expenses to refund', 'Frais à rembourser')}</th></tr></thead>
              <tbody>{items.map((x) => {
                const id = x.employe._id, on = open === id;
                return (
                  <React.Fragment key={id}>
                    <tr><td><button className="row-link" aria-expanded={on} onClick={() => setOpen(on ? '' : id)}>{on ? <ChevronDown size={15} /> : <ChevronRight size={15} />} <strong>{x.employe.nom}</strong></button>{x.verrouille && <> <Pill>{L('Payroll validated', 'Paie validée')}</Pill></>}</td>
                      <td className="r num">{x.typeSalaire === 'mensuel' ? mny(x.salaire) : L('see payroll', 'voir la paie')}</td><td className="r num">{x.maroc} {L('d', 'j')}</td><td className="r num">{x.etranger} {L('d', 'j')}{x.eur ? <small className="muted" style={{ display: 'block' }}>{n2(x.eur)} €</small> : null}</td>
                      <td className="r num">{mny(x.indemnites)}</td><td className="r num"><b>{mny(x.total)}</b></td><td className={`r num${x.aRembourser ? ' neg' : ''}`}>{x.aRembourser ? mny(x.aRembourser) : '—'}</td></tr>
                    {on && <tr><td colSpan={7}><Jours item={x} onSet={(d, z) => setJour(id, d, z)} /></td></tr>}
                  </React.Fragment>
                );
              })}</tbody></table>
          </div>
          <p className="muted small">{L('Before CNSS, AMO, absences and advances: the final amount is on the payslip (HR → Payroll). Expenses to refund are not added to the payslip.', 'Avant CNSS, AMO, absences et avances : le montant final est sur le bulletin (RH → Paie). Les frais à rembourser ne sont pas ajoutés au bulletin.')}</p>
        </>
      )}
    </div>
  );
}
