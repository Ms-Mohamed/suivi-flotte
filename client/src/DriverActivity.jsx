// Surveillance des envois chauffeurs côté bureau : toutes les 10 s on demande « quoi de neuf ? » ;
// chaque nouveauté s'affiche en bas à droite (chauffeur · dossier · ce qui a été envoyé) et prévient les pages ouvertes pour qu'elles se rafraîchissent seules.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
import { api } from './api.js';
import { L } from './format.js';
import { describeLog } from './pages/driverDescribe.js';

const POLL_MS = 10000;
const SHOW_MS = 9000;
const MAX_SHOWN = 4;
const EVENT = 'driver-activity';

/** Appelle `fn` dès que des chauffeurs ont envoyé quelque chose (pour rafraîchir une page sans attendre son minuteur). */
export function useOnDriverActivity(fn) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => { const h = () => ref.current(); window.addEventListener(EVENT, h); return () => window.removeEventListener(EVENT, h); }, []);
}

/** Phrase courte : « Karim a envoyé un message », « 2 photos ajoutées »… */
function sentence(it) {
  const { title, cat } = describeLog(it);
  if (!it.isNew) return it.newPhotos === 1 ? L('added a photo', 'a ajouté une photo') : L(`added ${it.newPhotos} photos`, `a ajouté ${it.newPhotos} photos`);
  if (cat === 'message') return `${L('sent a message', 'a envoyé un message')} : « ${String(it.data?.texte || it.note || '').slice(0, 80)} »`;
  if (cat === 'sos') return `${L('sent an EMERGENCY', 'a envoyé une URGENCE')} · ${title}`;
  const photos = it.photos ? ` (${it.photos} photo${it.photos > 1 ? 's' : ''})` : '';
  return `${L('sent', 'a envoyé')} : ${title}${photos}`;
}

export default function DriverActivityWatcher() {
  const nav = useNavigate();
  const since = useRef(null);
  const [shown, setShown] = useState([]);
  const close = useCallback((id) => setShown((s) => s.filter((x) => x.id !== id)), []);

  useEffect(() => {
    let live = true;
    const tick = async () => {
      if (document.hidden) return;                                   // onglet en arrière-plan : on ne pose pas de question inutile
      try {
        const r = await api(`/driver-activity${since.current ? `?since=${encodeURIComponent(since.current)}` : ''}`);
        if (!live) return;
        since.current = r.now;
        if (!r.items.length) return;
        const fresh = r.items.map((it) => ({ id: `${it._id}-${r.now}`, it }));
        setShown((s) => [...s, ...fresh].slice(-MAX_SHOWN));
        fresh.forEach((f) => setTimeout(() => close(f.id), SHOW_MS));
        window.dispatchEvent(new Event(EVENT));
      } catch { /* réseau coupé ou session expirée : la prochaine tentative reprendra là où on s'est arrêté */ }
    };
    tick();
    const t = setInterval(tick, POLL_MS);
    const onShow = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', onShow); };
  }, [close]);

  if (!shown.length) return null;
  return (
    <div className="dact" role="status" aria-live="polite">
      {shown.map(({ id, it }) => (
        <div key={id} className={`dact-card ${describeLog(it).cat === 'sos' && it.isNew ? 'sos' : ''}`}>
          <button className="dact-open" onClick={() => { close(id); if (it.employe?._id) nav(`/application-chauffeurs/${it.employe._id}`); }}>
            <span className="dact-ico"><Bell size={16} /></span>
            <span className="dact-txt">
              <strong>{it.employe?.nom || L('A driver', 'Un chauffeur')}{it.mission?.ref ? ` · ${L('Dossier', 'Dossier')} ${it.mission.ref}` : ''}</strong>
              <span>{sentence(it)}</span>
            </span>
          </button>
          <button className="dact-x" onClick={() => close(id)} aria-label={L('Close', 'Fermer')}><X size={15} /></button>
        </div>
      ))}
    </div>
  );
}
