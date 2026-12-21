// Lignes types de la facture (modèle papier) : sans base de données.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAIS_FACTURE, lignesFactureDossiers, lignesModele, referenceDossiers } from '../../shared/facture.js';
import { calcDoc, calcMission } from '../../shared/doc.js';
import { lignesDepuisMission } from '../src/biz/commercial.js';

const dossier = (over = {}) => ({ _id: 'x', ref: 'D-2026-760', marchandise: 'ASOS', tva: 0, mode: 'km', prixKm: 10.8, truck: { immatriculation: '14768D40' }, remorque: 'OX-99-JD',
  villeCharge: 'Tanger', villeDecharge: 'Berlin', dateChargement: '2026-12-04', dateDechargement: '2026-12-10', trajets: [{ kmClient: 3705, kmCamion: 3900 }], ...over });

test('dossier invoice: plates, usual charges, then trip details', () => {
  const l = lignesFactureDossiers([dossier()], lignesDepuisMission);
  assert.deepEqual(l.map((x) => x.designation), ['14768D40 OX-99-JD', ...FRAIS_FACTURE, 'Tanger Berlin\nDATE CHARGE-04-12-2026\nDATE DECHARGE-10-12-2026\nKILOMETRAGE-3900']);
  assert.equal(l[0].unite, 'KILOMETRAGE');
  assert.equal(l[0].qte, 3705);
});

test('added rows never change the dossier total', () => {
  for (const m of [dossier(), dossier({ mode: 'forfait', prixForfait: 5000, tva: 20, fraisChargement: 300 })]) {
    assert.equal(calcDoc({ lignes: lignesFactureDossiers([m], lignesDepuisMission) }).totalTTC, calcMission(m).totalTTC);
  }
});

test('usual charges are priced at 1 in the invoice currency', () => {
  const frais = (l) => l.filter((x) => FRAIS_FACTURE.includes(x.designation)).map((x) => x.pu);
  assert.deepEqual(frais(lignesFactureDossiers([dossier()], lignesDepuisMission, [], 10.8)), Array(5).fill(10.8));
  assert.deepEqual(frais(lignesModele(10.8)), Array(5).fill(10.8));
});

test('usual charges appear once when several dossiers share an invoice', () => {
  const l = lignesFactureDossiers([dossier(), dossier({ _id: 'y' })], lignesDepuisMission);
  assert.equal(l.length, 2 + FRAIS_FACTURE.length + 2);
});

test('subcontracted dossier without a truck keeps its original label', () => {
  assert.match(lignesFactureDossiers([dossier({ truck: null, remorque: '' })], lignesDepuisMission)[0].designation, /D-2026-760/);
});

test('manual invoice starts with every row of the template, rentals alone stay as they are', () => {
  assert.equal(lignesModele().length, 7);
  assert.deepEqual(lignesFactureDossiers([], lignesDepuisMission, [{ designation: 'Location' }]), [{ designation: 'Location' }]);
  assert.equal(referenceDossiers([dossier()]), 'D-2026-760 ASOS');
});
