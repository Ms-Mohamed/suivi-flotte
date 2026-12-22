// Mode démo (hébergement statique) : données d'exemple pour le suivi des chauffeurs du bureau (aucun serveur, rien de réel).
import { localDate } from '../../shared/calc.js';
const today = () => localDate();
const LOGS = () => {
  const date = today(); const emp = { _id: 'demo-emp', nom: 'Karim Driver', matricule: 'C01' }; const truck = { _id: 'demo-truck', immatriculation: '5028-D-40' }; const mission = { _id: 'demo-m1', ref: 'D-2026-001' };
  const base = { employe: emp, truck, mission, date, photos: [], valide: false, checklist: {}, data: {}, km: 0, litres: 0, montant: 0, reservoir: 0, note: '' };
  return [
    { ...base, _id: 'dl1', type: 'debut', heure: '07:30', km: 120000, data: { lieu: 'Tanger Med', etat: 'Tout est OK' }, valide: true },
    { ...base, _id: 'dl2', type: 'plein', heure: '10:15', km: 120250, litres: 300, produit: 'diesel', data: { lieu: 'Maroc' } },
    { ...base, _id: 'dl3', type: 'evenement', action: 'frais', heure: '11:40', montant: 85, data: { genre: 'Triptyque', sens: 'Export', devise: 'dh' } },
    { ...base, _id: 'dl4', type: 'controle', heure: '12:05', checklist: { authorisations: true, cmr: true, ma: false, tryptique: true }, note: 'MA manquant' },
    { ...base, _id: 'dl5', type: 'evenement', action: 'sos', heure: '14:20', note: 'Moteur chauffe', data: { genre: 'Panne', roule: false } },
  ];
};
const CARD = () => ({
  employe: { _id: 'demo-emp', nom: 'Karim Driver', telephone: '+212600000001' }, truck: '5028-D-40', dossiers: [{ _id: 'demo-m1', ref: 'D-2026-001', client: 'Client Export', statut: 'en_cours' }],
  etat: 'en_service', debutHeure: '07:30', finHeure: '', kmDebut: 120000, kmDernier: 120250, litres: 300, pleins: 1, aValider: 2, frais: 85, fraisEur: 0, avance: 1500, reste: 1415, photos: 0,
  urgences: [{ _id: 'dl5', heure: '14:20', genre: 'Panne', roule: false, note: 'Moteur chauffe', panne: '' }], messages: [{ heure: '13:10', texte: 'Je suis au port, attente du bateau' }], releves: 5, derniere: { heure: '14:20', type: 'evenement', action: 'sos' },
});
/** Renvoie la réponse de démonstration d'un endpoint chauffeurs, ou undefined si ce n'en est pas un. */
export function demoDriver(path) {
  const base = path.split('?')[0];
  if (base === '/driver-suivi') return { date: today(), items: [CARD()], kpis: { chauffeurs: 1, enService: 1, absents: 0, urgences: 1, aValider: 2, litres: 300, frais: 85 } };
  if (base === '/driver-logs') { const items = LOGS(); return { items, total: items.length, kpis: { total: items.length, aValider: 1, photos: 0 } }; }
  if (base === '/driver-logs/fiche-km') return { items: [{ date: today(), chauffeur: 'Karim Driver', truck: '5028-D-40', kmDebut: 120000, kmFin: 0, reservoirDebut: 80, reservoirFin: null, distance: 0 }], total: 1 };
  return undefined;
}
