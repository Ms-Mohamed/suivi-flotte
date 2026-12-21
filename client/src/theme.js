import { useSyncExternalStore } from 'react';

// Thème clair / sombre : choix persisté ; sans choix, on suit le système. Appliqué au chargement par public/theme-init.js.
const THEME_KEY = 'sf_theme';
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set();

function readSaved() {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}
const currentTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  listeners.forEach((notify) => notify());
}
function applySavedOrSystem() {
  const saved = readSaved();
  applyTheme(saved === 'dark' || saved === 'light' ? saved : (systemDark.matches ? 'dark' : 'light'));
}
systemDark.addEventListener('change', applySavedOrSystem);
// Un changement fait dans un autre onglet s'applique ici aussi.
window.addEventListener('storage', (e) => { if (e.key === THEME_KEY) applySavedOrSystem(); });

export function setTheme(theme) {
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* stockage indisponible : valable jusqu'au rechargement */ }
  applyTheme(theme);
}

function subscribe(notify) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}
export const useTheme = () => useSyncExternalStore(subscribe, currentTheme);
