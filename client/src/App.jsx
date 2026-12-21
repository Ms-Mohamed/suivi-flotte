import React, { useEffect, useState, createContext, useContext } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Truck, LogOut, Menu, X } from 'lucide-react';
import { api, getToken, setToken, setUnauthorizedHandler, DEMO } from './api.js';
import ErrorBoundary from './ErrorBoundary.jsx';
import DriverActivityWatcher from './DriverActivity.jsx';
import { ToastProvider, Spinner } from './components.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Trucks from './pages/Trucks.jsx';
import Statement from './pages/Statement.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Users from './pages/Users.jsx';
import ImportPage from './pages/Import.jsx';
import Operations from './pages/Operations.jsx';
import Weeks from './pages/Weeks.jsx';
import Rapport from './pages/Rapport.jsx';
import Carburant from './pages/Carburant.jsx';
import Maintenance from './pages/Maintenance.jsx';
import TruckHistory from './pages/TruckHistory.jsx';
import * as Com from './pages/Commercial.jsx';
import * as ST from './pages/SousTraitance.jsx';
import * as ACH from './pages/Achats.jsx';
import * as RH from './pages/RH.jsx';
import * as FL from './pages/FleetExtra.jsx';
import { ROLE_LABEL } from './format.js';
import LangToggle from './LangToggle.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import CurrencyToggle from './CurrencyToggle.jsx';
import { setEurRate } from './format.js';
import { SideNav, PageTabs, GearMenu, ComingSoon, Allarms } from './Navigation.jsx';
import DossierDetail from './pages/DossierDetail.jsx';
import * as DOS from './pages/Dossiers.jsx';
import { AdminDocuments, DocumentAlerts } from './pages/AdminDocs.jsx';
import { TruckCosts, GlobalCosts, FuelInvoices } from './pages/Couts.jsx';
import { ReleveBancaire, Tmsa } from './pages/Tresorerie.jsx';
import { DriverApp, DriverLogsOffice, DriverDayOffice } from './pages/DriverApp.jsx';

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export const DEMO_USER = { id: 'demo', email: 'demo@flotte.local', nom: 'Visiteur (démo)', role: 'admin', actif: true };

export default function App() {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [ready, setReady] = useState(false);
  const nav = useNavigate();

  const logout = () => { if (DEMO) { nav('/'); return; } setToken(null); setUser(null); nav('/connexion'); };
  useEffect(() => { setUnauthorizedHandler(logout); }); // eslint-disable-line
  useEffect(() => {
    (async () => {
      if (DEMO) { setUser(DEMO_USER); try { setSettings(await api('/settings')); } catch { /* ignore */ } } else if (getToken()) {
        try { const [{ user }, s] = await Promise.all([api('/auth/me'), api('/settings')]); setUser(user); setSettings(s); } catch { /* serveur ou réseau indisponible : on garde le jeton (un 401 est déjà géré par api.js) */ }
      }
      setReady(true);
    })();
  }, []);

  setEurRate(settings?.tauxEurMad);
  if (!ready) return <div className="boot"><Spinner /></div>;
  const login = async (token, u) => { setToken(token); setUser(u); setSettings(await api('/settings')); nav('/'); };

  return (
    <ToastProvider>
      <AppCtx.Provider value={{ user, settings, setSettings, logout }}>
        <Routes>
          <Route path="/connexion" element={user ? <Navigate to="/" replace /> : <Login onLogin={login} />} />
          <Route path="/*" element={!user ? <Navigate to="/connexion" replace /> : user.role === 'chauffeur' ? <DriverApp /> : <Shell />} />
        </Routes>
      </AppCtx.Provider>
    </ToastProvider>
  );
}

function Shell() {
  const { user, settings, logout } = useApp();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <div className="shell">
      <header className="mobilebar">
        <button className="icon-btn" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X size={20} /> : <Menu size={20} />}</button>
        <strong>Suivi Flotte</strong>
      </header>
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <span className="logo"><Truck size={20} /></span>
          <div><strong>Suivi Flotte</strong><small>{settings?.societe}</small></div>
          <GearMenu role={user.role} />
        </div>
        <SideNav role={user.role} />
        <div className="sidebar-foot">
          <div className="me"><span className="avatar">{(user.nom || user.email)[0].toUpperCase()}</span><div><strong>{user.nom}</strong><small>{ROLE_LABEL[user.role]} · {user.email}</small></div></div>
          <ThemeToggle />
          <LangToggle />
          <CurrencyToggle />
          <button className="navlink" onClick={logout}><LogOut size={19} />Se déconnecter</button>
        </div>
      </aside>
      <DriverActivityWatcher />
      <main className="main">
        {DEMO && <div className="demo-banner">Mode démo — les modifications ne sont pas enregistrées</div>}
        <PageTabs role={user.role} />
        <ErrorBoundary key={loc.pathname}><Routes>
          <Route index element={<Dashboard />} />
          <Route path="camions" element={<Trucks />} />
          <Route path="camion/:id" element={<TruckHistory />} />
          <Route path="camion/:id/:month" element={<Statement />} />
          <Route path="operations" element={<Operations />} />
          <Route path="semaines" element={<Weeks />} />
          <Route path="gasoil" element={<Carburant />} />
          <Route path="maintenance" element={<Maintenance />} />
          <Route path="missions" element={<Com.Missions />} />
          <Route path="clients" element={<Com.Clients />} />
          <Route path="devis" element={<Com.Devis />} />
          <Route path="bons-livraison" element={<Com.BonsLivraison />} />
          <Route path="factures" element={<Com.Factures />} />
          <Route path="dossier/invoice" element={<Com.Factures />} />
          <Route path="allarms" element={<Allarms role={user.role} />} />
          <Route path="bientot/:key" element={<ComingSoon />} />
          <Route path="dossier/:id" element={<DossierDetail />} />
          <Route path="dossier/frais" element={<DOS.DossierFrais />} />
          <Route path="dossier/km" element={<DOS.DossierTrajets mode="km" />} />
          <Route path="dossier/turnover" element={<DOS.Turnover />} />
          <Route path="dossier/historique" element={<DOS.DossierHistorique />} />
          <Route path="dossier/combiner" element={<DOS.DossierCombine />} />
          <Route path="dossier/deplacement" element={<DOS.DossierTrajets mode="deplacement" />} />
          <Route path="dossier/gasoil" element={<DOS.DossierGasoil />} />
          <Route path="dossier/documents" element={<DOS.DossierDocuments />} />
          <Route path="couts-camions" element={<TruckCosts />} />
          {['pneus', 'adblue', 'peage', 'insurance', 'lease', 'deprication'].map((c) => <Route key={c} path={`couts-camions/${c}`} element={<TruckCosts cat={c} />} />)}
          <Route path="tous-les-couts" element={<GlobalCosts />} />
          {['lignes', 'maintenance', 'pneus', 'carburant', 'peage', 'trucks', 'deplacement', 'salary', 'shipments', 'achats', 'office'].map((c) => <Route key={c} path={`tous-les-couts/${c}`} element={<GlobalCosts cat={c} />} />)}
          <Route path="chauffeurs/liste" element={user.role === 'admin' ? <RH.Chauffeurs /> : <Navigate to="/" replace />} />
          <Route path="chauffeurs/documents" element={<AdminDocuments scope="chauffeur" />} />
          <Route path="chauffeurs/alarmes" element={<DocumentAlerts scope="chauffeur" />} />
          <Route path="bureau/documents" element={<AdminDocuments scope="bureau" />} />
          <Route path="deplacements" element={<DOS.DeplacementOverview />} />
          <Route path="releve-bancaire" element={<ReleveBancaire />} />
          <Route path="tmsa" element={<Tmsa />} />
          <Route path="factures-carburant" element={<FuelInvoices />} />
          <Route path="application-chauffeurs" element={<DriverLogsOffice />} />
          <Route path="application-chauffeurs/:emp" element={<DriverDayOffice />} />
          <Route path="avoirs" element={<Com.Avoirs />} />
          <Route path="paiements" element={<Com.Paiements />} />
          <Route path="releve-reglements" element={<Com.ReleveReglements />} />
          <Route path="releve-missions" element={<Com.ReleveMissions />} />
          <Route path="caisse" element={<Com.Caisse />} />
          <Route path="depenses" element={<Com.Depenses />} />
          <Route path="rentabilite" element={<Com.Rentabilite />} />
          <Route path="st/operations" element={<ST.OperationsST />} />
          <Route path="st/sous-traitants" element={<ST.SousTraitants />} />
          <Route path="st/vehicules" element={<ST.VehiculesST />} />
          <Route path="st/tonnage" element={<ST.RapportTonnage />} />
          <Route path="st/paiements" element={<ST.SuiviPaiementsST />} />
          <Route path="achats" element={<ACH.Achats />} />
          <Route path="achats/fournisseurs" element={<ACH.Fournisseurs />} />
          <Route path="achats/articles" element={<ACH.Articles />} />
          <Route path="achats/paiements" element={<ACH.SuiviPaiementsAchats />} />
          <Route path="achats/releve" element={<ACH.ReleveAchats />} />
          {['employes:Employes', 'pointage:Pointage', 'avances:Avances', 'primes:Primes', 'paie:Paie', 'contrats:Contrats', 'alertes:AlertesRH'].map((x) => { const [path, name] = x.split(':'); const C = RH[name]; return <Route key={path} path={`rh/${path}`} element={user.role === 'admin' ? <C /> : <Navigate to="/" replace />} />; })}
          <Route path="documents" element={<FL.DocumentsVehicules />} />
          <Route path="alertes-vehicules" element={<FL.AlertesVehicules />} />
          <Route path="disponibilite" element={<FL.Disponibilite />} />
          <Route path="calendrier" element={<FL.Calendrier />} />
          <Route path="locations" element={<FL.Locations />} />
          <Route path="rapport-heures" element={<FL.RapportHeures />} />
          <Route path="pannes" element={<FL.Pannes />} />
          <Route path="pieces" element={<FL.Pieces />} />
          <Route path="mouvements-pieces" element={<FL.MouvementsPieces />} />
          <Route path="rapports" element={<Reports />} />
          <Route path="rapport" element={<Rapport />} />
          <Route path="import" element={user.role === 'lecture' ? <Navigate to="/" replace /> : <ImportPage />} />
          <Route path="utilisateurs" element={user.role === 'admin' ? <Users /> : <Navigate to="/" replace />} />
          <Route path="parametres" element={user.role === 'admin' ? <Settings /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes></ErrorBoundary>
      </main>
    </div>
  );
}
