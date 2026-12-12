// Pièces jointes : contrôle du fichier envoyé (format réel = extension), stockage et renvoi au navigateur.
// Utilisé par les dossiers, documents chauffeurs / bureau, HV Holland et l'application chauffeurs.
import express from 'express';
import { httpError } from './util.js';
import { putFile, getFile, delFile } from './fileStore.js';

export const EXT_MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
export const rawUpload = express.raw({ type: 'application/octet-stream', limit: '10mb' });

const matchesFormat = (ext, buf) => {
  const head = buf.subarray(0, 4).toString('latin1');
  if (ext === 'pdf') return head.startsWith('%PDF');
  if (ext === 'jpg' || ext === 'jpeg') return buf[0] === 0xff && buf[1] === 0xd8;
  if (ext === 'png') return head.startsWith('\x89PNG');
  if (ext === 'webp') return head === 'RIFF';
  return false;
};

/** Valide le corps brut de la requête et l'enregistre sous `<prefix>-<horodatage>.<ext>`. Renvoie la référence du fichier. */
export async function storeUpload(req, prefix, allowed = Object.keys(EXT_MIME)) {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw httpError(400, 'Fichier vide');
  let nom;
  try { nom = decodeURIComponent(String(req.headers['x-filename'] || 'document')); } catch { throw httpError(400, 'Nom de fichier invalide'); }
  nom = nom.replace(/[^\w.\- ]+/g, '_').slice(-80);
  const ext = (nom.split('.').pop() || '').toLowerCase();
  if (!EXT_MIME[ext] || !allowed.includes(ext)) throw httpError(400, `Format non accepté (${allowed.map((e) => e.toUpperCase()).join(', ')})`);
  if (!matchesFormat(ext, req.body)) throw httpError(400, 'Le contenu du fichier ne correspond pas à son format');
  const chemin = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}.${ext}`;
  await putFile(chemin, req.body);
  return { nom, mime: EXT_MIME[ext], taille: req.body.length, chemin };
}

/** Envoie un fichier stocké (affichage dans le navigateur, sans interprétation de type, sans script). */
export async function sendStored(res, f) {
  if (!f?.chemin) throw httpError(404, 'Aucun fichier');
  const buf = await getFile(f.chemin).catch(() => { throw httpError(404, 'Fichier introuvable sur le serveur'); });
  res.setHeader('Content-Type', f.mime || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader('Content-Disposition', `inline; filename="${String(f.nom || 'document').replace(/["\r\n]/g, '')}"`);
  res.send(buf);
}

export const removeStored = async (f) => { if (f?.chemin) await delFile(f.chemin); };
