import { getSettings } from '../models.js';
import { TARIFS_JOUR } from '../../../shared/salaire.js';
import { plain } from './util.js';

export const PAIE_DEFAUTS = { cnssTaux: 4.48, amoTaux: 2.26, plafondCnss: 6000, majorationHS: 25, joursMois: 26, heuresMois: 191, ...TARIFS_JOUR };
export const paieConfig = async () => { const s = plain(await getSettings()); return { ...PAIE_DEFAUTS, ...(s.paie || {}) }; };
