// Photos des relevés chauffeurs : chargées une seule fois (avec le jeton) et partagées entre la chronologie et le mur de photos.
import { useEffect, useRef, useState } from 'react';
import { getToken } from '../api.js';

export const photoKey = (logId, n) => `${logId}:${n}`;

/** @returns {Record<string,string>} clé `${logId}:${n}` → URL d'objet prête à afficher. */
export function usePhotos(logs) {
  const [urls, setUrls] = useState({});
  const made = useRef(new Map());
  useEffect(() => {
    let live = true;
    setUrls(Object.fromEntries([...made.current].filter(([, u]) => u)));
    (async () => {
      for (const l of logs || []) {
        for (let i = 0; i < (l.photos || []).length; i++) {
          const key = photoKey(l._id, i);
          if (made.current.has(key)) continue;
          made.current.set(key, '');
          try {
            const r = await fetch(`/api/driver-logs/${l._id}/photos/${i}`, { headers: { Authorization: `Bearer ${getToken()}` } });
            if (!r.ok) throw new Error('photo');
            const u = URL.createObjectURL(await r.blob()); made.current.set(key, u);
            if (live) setUrls((p) => ({ ...p, [key]: u }));
          } catch { made.current.delete(key); }
        }
      }
    })();
    return () => { live = false; };
  }, [logs]);
  useEffect(() => () => { made.current.forEach((u) => u && URL.revokeObjectURL(u)); made.current.clear(); }, []);
  return urls;
}
