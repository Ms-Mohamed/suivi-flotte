// Ce que le chauffeur a payé de sa poche : frais de route et prix d'un déplacement sans le camion. Utilisé par l'API et l'interface.
export const ACTIONS_DEPENSE = ['frais', 'deplacement'];
/** Un frais, ou un déplacement payé : à valider par le bureau, puis remboursé par le dossier. Un trajet gratuit ou une arrivée n'est pas une dépense. */
export const estDepense = (l) => l.action === 'frais' || (l.action === 'deplacement' && l.montant > 0);
