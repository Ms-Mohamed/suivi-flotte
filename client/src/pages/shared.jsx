// Petits éléments partagés par les nouveaux écrans (dossiers, documents, coûts, HV, application chauffeurs).
import React from 'react';
import { Pill } from '../crud.jsx';
import { L } from '../format.js';

export const DOC_STATUS = {
  expire: [L('Expired', 'Expiré'), 'neg'], j7: [L('≤ 7 days', '≤ 7 jours'), 'neg'], j15: [L('≤ 15 days', '≤ 15 jours'), 'warn'],
  j30: [L('≤ 30 days', '≤ 30 jours'), 'warn'], valide: [L('Valid', 'Valide'), 'pos'], sans_date: [L('No date', 'Sans date'), ''],
};
export function DocStatusPill({ r }) {
  const [label, tone] = DOC_STATUS[r.statut] || [r.statut, ''];
  if (r.jours == null) return <Pill tone={tone}>{label}</Pill>;
  const text = r.jours < 0 ? L(`Expired ${-r.jours} d ago`, `Expiré depuis ${-r.jours} j`) : r.jours === 0 ? L('Expires today', "Expire aujourd'hui") : `${r.statut === 'valide' ? `${label} · ` : ''}${r.jours} ${L('d', 'j')}`;
  return <Pill tone={tone}>{text}</Pill>;
}

export const ACCEPT_DOCS = '.pdf,.jpg,.jpeg,.png,.webp';
export const MAX_UPLOAD = 10 * 1024 * 1024;
/** Ouvre le sélecteur de fichiers et transmet le fichier choisi (10 Mo maximum). */
export function pickFile(accept, onFile, onTooBig) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = accept;
  input.onchange = () => { const f = input.files?.[0]; if (!f) return; if (f.size > MAX_UPLOAD) onTooBig?.(); else onFile(f); };
  input.click();
}
export const tooBig = (toast) => () => toast(L('File too large (10 MB maximum)', 'Fichier trop volumineux (10 Mo maximum)'), 'err');

/** Onglets internes d'une page (boutons). */
export function SubTabs({ value, onChange, items }) {
  return (
    <div className="page-tabs" role="tablist" translate="no">
      {items.map(([k, label]) => <button type="button" key={k} role="tab" aria-selected={value === k} className={`page-tab ${value === k ? 'active' : ''}`} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  );
}
