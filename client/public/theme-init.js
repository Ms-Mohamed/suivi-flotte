// Applique le thème avant le premier affichage (fichier séparé : la CSP interdit les scripts en ligne).
// Sans choix enregistré, on suit le réglage du système. Même clé que src/theme.js.
(function () {
  var saved = null;
  try { saved = localStorage.getItem('sf_theme'); } catch (e) { /* stockage indisponible */ }
  var dark = saved === 'dark' || (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
