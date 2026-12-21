import React from 'react';
import { calcDoc } from '../../shared/doc.js';
import { fmtDate, nombreEnLettresFr } from './format.js';

// Facture imprimable, copie du modèle papier du client : toujours en français, quelle que soit la langue de l'interface.
const fr = (min, max) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: min, maximumFractionDigits: max });
const montant = fr(2, 2); const quantite = fr(0, 2); const prix = fr(0, 4);
const MONNAIE = { EUR: ['Euro', 'Euros'], MAD: ['Dirham', 'Dirhams'] };

const majuscules = (s) => s.replace(/(^|[\s-])(\p{L})/gu, (_, sep, c) => sep + c.toUpperCase());
function sommeEnLettres(total, devise) {
  const centimes = Math.round(Math.abs(total) * 100); const entier = Math.floor(centimes / 100); const reste = centimes % 100;
  const [un, plusieurs] = MONNAIE[devise];
  return majuscules(`${nombreEnLettresFr(entier)} ${entier > 1 ? plusieurs : un}`) + (reste ? ` et ${majuscules(nombreEnLettresFr(reste))} Centime${reste > 1 ? 's' : ''}` : '');
}

/** Les montants sont enregistrés en MAD ; une facture en EUR est imprimée au taux figé sur la facture. */
function enDevise(doc) {
  const taux = doc.devise === 'EUR' && doc.taux > 0 ? doc.taux : 1;
  return { lignes: [...(doc.lignes || []).map((l) => ({ ...l, pu: l.pu / taux })), ...(doc.fraisSupp || []).map((f) => ({ designation: f.libelle, qte: 1, pu: f.montant / taux, tva: f.tva, unite: 'U' }))], remisePct: doc.remisePct };
}

export default function FactureSheet({ doc, tiers, settings }) {
  const e = settings?.entreprise || {};
  const devise = doc.devise === 'EUR' ? 'EUR' : 'MAD';
  const t = calcDoc(enDevise(doc));
  const legal = [['ICE', e.ice], ['IF', e.if], ['RC', e.rc], ['Patente', e.patente], ['CNSS', e.cnss]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' - ');
  return (
    <div className="doc-sheet fac" translate="no" lang="fr">
      <div className="fac-co">
        <strong>{settings?.societe}</strong>
        {[e.adresse, e.ville, e.telephone].filter(Boolean).map((x) => <div key={x}>{x}</div>)}
        {e.email && <div><u>{e.email}</u></div>}
      </div>
      <div className="fac-head">
        <div>
          <h2>Facture: {doc.numero || 'BROUILLON'}</h2>
          <div>Date: {fmtDate(doc.date)}</div>
          {doc.prestation && <div>Référence: {doc.prestation}</div>}
        </div>
        <div className="fac-client">
          <strong>{tiers?.nom}</strong>
          {[tiers?.adresse, tiers?.ville, tiers?.email].filter(Boolean).map((x) => <div key={x}>{x}</div>)}
          {tiers?.ice && <div>ICE: {tiers.ice}</div>}
        </div>
      </div>
      <table>
        <thead><tr><th>Description</th><th className="c">Qté</th><th className="c">Udm</th><th className="c">PU HT</th><th className="r">Total</th></tr></thead>
        <tbody>{t.lines.map((l, i) => (
          <tr key={i}><td className="desc">{l.designation}</td><td className="c">{quantite.format(l.qte)}</td><td className="c">{l.unite || 'U'}</td><td className="c">{prix.format(l.pu)}</td><td className="r">{montant.format(l.totalHT)}</td></tr>))}</tbody>
      </table>
      <div className="fac-sum">
        <div>Arrêtée la présente facture à la somme de :<br />{sommeEnLettres(t.totalTTC, devise)}
          {doc.observation && <p>{doc.observation}</p>}</div>
        <div className="fac-tot">
          {t.remise > 0 && <div><span>REMISE ({quantite.format(doc.remisePct)} %)</span><span>− {montant.format(t.remise)}</span></div>}
          <div><span>TOTAL HT</span><span>{montant.format(t.totalHT)}</span></div>
          <div><span>TVA</span><span>{montant.format(t.totalTVA)}</span></div>
          <div><span>TOTAL TTC</span><span>{montant.format(t.totalTTC)}</span></div>
        </div>
      </div>
      <div className="fac-foot">
        <div>{settings?.societe}</div>
        {legal && <div>{legal}</div>}
        {e.rib && <div>RIB: {e.rib} {e.banque}</div>}
        {e.mentions && <div>{e.mentions}</div>}
      </div>
    </div>
  );
}
