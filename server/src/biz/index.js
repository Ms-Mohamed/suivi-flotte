import { mountCommercial } from './commercial.js';
import { mountFleetExtra } from './fleetExtra.js';
import { mountSousTraitance } from './sousTraitance.js';
import { mountAchats } from './achats.js';
import { mountRH } from './rh.js';
import { mountDossiers } from './dossiers.js';
import { mountDocuments } from './documents.js';
import { mountCouts } from './couts.js';
import { mountRentabilite } from './rentabilite.js';
import { mountTresorerie } from './tresorerie.js';
import { mountDriverApp } from './driverApp.js';
import { mountPairing } from './pairing.js';
import { mountSalaireChauffeur } from './salaireChauffeur.js';
export function mountBiz(r) {
  mountCommercial(r); mountFleetExtra(r); mountSousTraitance(r); mountAchats(r); mountRH(r);
  mountDossiers(r); mountDocuments(r); mountCouts(r); mountRentabilite(r); mountTresorerie(r); mountDriverApp(r); mountPairing(r); mountSalaireChauffeur(r);
}
