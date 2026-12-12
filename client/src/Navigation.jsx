import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, useLocation, useParams } from 'react-router-dom';
import { Banknote, BellRing, Briefcase, CalendarDays, ChartColumn, ChevronDown, ChevronRight, ClipboardCheck, ClipboardList, Coins, Contact, FilePlus, FileText, FileUp, FolderOpen, Fuel, Gauge, Handshake, History, Hourglass, Layers, LayoutDashboard, Paperclip, Receipt, Route, Settings, ShieldCheck, ShoppingCart, Siren, SlidersHorizontal, Smartphone, TrendingUp, Users } from 'lucide-react';
import { IS_EN } from './i18n/lang.js';
import { menuFor, isItemActive, tabGroupFor, findSoon } from './nav.js';
import { AlertesVehicules } from './pages/FleetExtra.jsx';
import { AlertesRH } from './pages/RH.jsx';
import { DocumentAlerts } from './pages/AdminDocs.jsx';

// Icônes du menu, référencées par leur nom dans nav.js.
const Icons = { Banknote, BellRing, Briefcase, CalendarDays, ChartColumn, ClipboardCheck, ClipboardList, Coins, Contact, FilePlus, FileText, FileUp, FolderOpen, Fuel, Gauge, Handshake, History, Layers, LayoutDashboard, Paperclip, Receipt, Route, ShieldCheck, ShoppingCart, Siren, Smartphone, TrendingUp, Users };
const Cog = Settings;
const UsersIcon = Users;
const NAV_STATE_KEY = 'sf_nav_menu';

/** Libellé du menu dans la langue choisie (le menu n'est pas retraduit par le module i18n : translate="no"). */
const label = (x) => (IS_EN ? x.en : x.fr);
const Icon = ({ name, size }) => { const C = Icons[name]; return C ? <C size={size} /> : null; };

function readOpenSections() {
  try { return JSON.parse(localStorage.getItem(NAV_STATE_KEY) || '[]'); } catch { return []; }
}

/** Menu latéral : reprend la feuille Excel (sections repliables, sous-éléments, sections à lien unique). */
export function SideNav({ role }) {
  const { pathname } = useLocation();
  const sections = menuFor(role);
  const activeSection = sections.find((s) => (s.items ? s.items.some((i) => isItemActive(i, pathname) || (i.children || []).some((c) => isItemActive(c, pathname))) : false))?.id;
  const [open, setOpen] = useState(readOpenSections);
  useEffect(() => { if (activeSection) setOpen((o) => (o.includes(activeSection) ? o : [...o, activeSection])); }, [activeSection]);
  const toggle = (id) => setOpen((o) => {
    const next = o.includes(id) ? o.filter((x) => x !== id) : [...o, id];
    try { localStorage.setItem(NAV_STATE_KEY, JSON.stringify(next)); } catch { /* stockage indisponible : l'état reste en mémoire */ }
    return next;
  });

  return (
    <nav translate="no" aria-label={IS_EN ? 'Main menu' : 'Menu principal'}>
      {sections.map((s) => (s.items ? (
        <div className="navgroup" key={s.id}>
          <button type="button" className="navgroup-title" onClick={() => toggle(s.id)} aria-expanded={open.includes(s.id)}>
            {label(s)}{open.includes(s.id) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {open.includes(s.id) && s.items.map((i) => (
            <React.Fragment key={i.to}>
              <NavLink to={i.to} end={i.end} className={() => `navlink sub ${isItemActive(i, pathname) ? 'active' : ''}`}><Icon name={i.icon} size={17} />{label(i)}</NavLink>
              {(i.children || []).map((c) => (
                <NavLink key={c.to} to={c.to} className={() => `navlink child ${isItemActive(c, pathname) ? 'active' : ''}`}>{label(c)}</NavLink>
              ))}
            </React.Fragment>
          ))}
        </div>
      ) : (
        <NavLink key={s.id} to={s.to} className={() => `navlink top ${isItemActive(s, pathname) ? 'active' : ''}`}><Icon name={s.icon} size={19} />{label(s)}</NavLink>
      )))}
    </nav>
  );
}

/** Onglets en haut de page : pages existantes rangées sous un élément du menu. */
export function PageTabs({ role }) {
  const { pathname } = useLocation();
  const tabs = tabGroupFor(pathname, role);
  if (!tabs) return null;
  return (
    <nav className="page-tabs no-print" aria-label="Onglets">
      {tabs.map((t) => <NavLink key={t.to} to={t.to} end className={({ isActive }) => `page-tab ${isActive ? 'active' : ''}`}>{t.label}</NavLink>)}
    </nav>
  );
}

const GEAR_LINKS = [
  { to: '/utilisateurs', label: 'Utilisateurs', icon: UsersIcon, roles: ['admin'] },
  { to: '/parametres', label: 'Paramètres', icon: SlidersHorizontal, roles: ['admin'] },
  { to: '/import', label: 'Import Excel', icon: FileUp, roles: ['admin', 'saisie'] },
];

/** Roue dentée : utilisateurs, paramètres et import Excel (hors du menu du client). */
export function GearMenu({ role }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const links = GEAR_LINKS.filter((l) => l.roles.includes(role));
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); };
  }, [open]);
  if (!links.length) return null;
  const onGearPage = links.some((l) => l.to === pathname);
  return (
    <div className="gear" ref={ref}>
      <button type="button" className={`icon-btn gear-btn ${onGearPage ? 'active' : ''}`} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Paramètres" title="Paramètres">
        <Cog size={18} />
      </button>
      {open && (
        <div className="gear-menu" role="menu">
          {links.map((l) => <NavLink key={l.to} to={l.to} role="menuitem" className={({ isActive }) => `navlink sub ${isActive ? 'active' : ''}`}><l.icon size={17} />{l.label}</NavLink>)}
        </div>
      )}
    </div>
  );
}

const PHASES = {
  1: ['Dossier', 'Dossier'],
  2: ['Alarms & documents', 'Alarmes & documents'],
  3: ['Costs', 'Coûts'],
  4: ['Deplacement, control cash & TMSA', 'Déplacement, contrôle caisse & TMSA'],
  5: ['HV Holland', 'HV Holland'],
  6: ['Driver app', 'Application chauffeurs'],
};

/** Page provisoire d'un élément du menu pas encore développé : rappelle la demande de la feuille Excel. */
export function ComingSoon() {
  const { key } = useParams();
  const item = findSoon(key);
  if (!item) return <Navigate to="/" replace />;
  const phase = PHASES[item.phase];
  return (
    <div translate="no">
      <div className="page-head"><div><h1>{label(item)}</h1><p className="muted">{IS_EN ? 'Coming soon' : 'Bientôt disponible'}</p></div></div>
      <div className="card soon-card">
        <Hourglass size={28} />
        <div>
          <strong>{IS_EN ? `Planned in phase ${item.phase}: ${phase[0]}` : `Prévu en phase ${item.phase} : ${phase[1]}`}</strong>
          {item.notes.length > 0 && <ul>{item.notes.map(([en, fr]) => <li key={en}>{IS_EN ? en : fr}</li>)}</ul>}
        </div>
      </div>
    </div>
  );
}

/** Dashboard › allarms : toutes les alertes au même endroit (véhicules, et RH pour l'administrateur). */
export function Allarms({ role }) {
  return (
    <>
      <AlertesVehicules />
      <DocumentAlerts title={IS_EN ? 'Document alarms — drivers, office, carriers' : 'Alarmes documents — chauffeurs, bureau, transporteurs'} />
      {role === 'admin' && <AlertesRH />}
    </>
  );
}
