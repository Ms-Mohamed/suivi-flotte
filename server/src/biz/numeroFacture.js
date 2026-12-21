// Numéro définitif des factures : AAMM-F-00000 (ex. 2612-F-00665), compteur continu.
// Tant que le dernier numéro utilisé n'est pas renseigné (Paramètres), l'ancien format F-0001-AAAA est conservé.
import { z } from 'zod';
import { requireRole } from '../auth.js';
import { wrap, httpError } from './util.js';
import { Counter, Facture, nextNumber } from './models.js';

const CLE = 'FACTURE-CONTINU';
const MAX = 99999;
const FORMAT = /^\d{4}-F-(\d{5})$/;
export const formatNumero = (date, seq) => `${date.slice(2, 4)}${date.slice(5, 7)}-F-${String(seq).padStart(5, '0')}`;

export async function numeroFacture(date) {
  const c = await Counter.findOneAndUpdate({ key: CLE }, { $inc: { seq: 1 } }, { new: true });
  return c ? formatNumero(date, c.seq) : nextNumber('F', Number(date.slice(0, 4)));
}

/** Plus grand numéro déjà émis dans le nouveau format : le compteur ne peut pas redescendre dessous. */
async function plusGrandEmis() {
  const docs = await Facture.find({ numero: FORMAT }).select('numero').lean();
  return docs.reduce((m, d) => Math.max(m, Number(FORMAT.exec(d.numero)[1])), 0);
}

export function mountNumeroFacture(r) {
  r.get('/numerotation-factures', requireRole(), wrap(async (req, res) => {
    const c = await Counter.findOne({ key: CLE }).lean();
    res.json({ dernier: c ? c.seq : null });
  }));
  r.put('/numerotation-factures', requireRole(), wrap(async (req, res) => {
    const { dernier } = z.object({ dernier: z.number().int().min(0).max(MAX - 1) }).parse(req.body);
    const max = await plusGrandEmis();
    if (dernier < max) throw httpError(409, `La facture ${String(max).padStart(5, '0')} existe déjà : indiquez ce numéro ou un numéro plus grand`);
    const c = await Counter.findOneAndUpdate({ key: CLE }, { $set: { seq: dernier } }, { new: true, upsert: true });
    res.json({ dernier: c.seq });
  }));
}
