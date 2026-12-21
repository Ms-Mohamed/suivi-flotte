import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { IS_EN } from './i18n/lang.js';
import { setTheme, useTheme } from './theme.js';

/** Bouton clair ⇄ sombre. Le libellé indique le mode vers lequel on bascule. */
export default function ThemeToggle({ className = 'navlink', iconOnly = false }) {
  const isDark = useTheme() === 'dark';
  const target = isDark ? 'light' : 'dark';
  const text = isDark ? (IS_EN ? 'Light mode' : 'Mode clair') : (IS_EN ? 'Dark mode' : 'Mode sombre');
  const Icon = isDark ? Sun : Moon;
  return (
    <button type="button" className={className} onClick={() => setTheme(target)} aria-label={text} title={text} translate="no" data-theme-toggle>
      <Icon size={iconOnly ? 18 : 19} />{!iconOnly && text}
    </button>
  );
}
