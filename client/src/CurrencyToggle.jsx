import React from 'react';
import { Euro } from 'lucide-react';
import { IS_EN } from './i18n/lang.js';
import { CUR, setCur } from './format.js';

/** Bouton MAD ⇄ EUR : change la devise d'affichage (taux de change dans les paramètres). Les montants enregistrés restent en MAD. */
export default function CurrencyToggle({ className = 'navlink' }) {
  const target = CUR === 'EUR' ? 'MAD' : 'EUR';
  const text = IS_EN ? `Show amounts in ${target}` : `Afficher en ${target}`;
  return (
    <button type="button" className={className} onClick={() => setCur(target)} aria-label={text} title={text} data-currency-toggle>
      <Euro size={19} />{text}
    </button>
  );
}
