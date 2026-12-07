import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { api } from './api.js';
import Home from './pages/Home.jsx';
import Listings from './pages/Listings.jsx';
import ListingDetail from './pages/ListingDetail.jsx';
import Publish from './pages/Publish.jsx';
import Messages from './pages/Messages.jsx';
import Market from './pages/Market.jsx';
import Services from './pages/Services.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Landlord from './pages/Landlord.jsx';
import PaymentReturn from './pages/PaymentReturn.jsx';
import { Login, Register } from './pages/Auth.jsx';
import { RequireAuth, NotificationBell } from './components.jsx';
import Admin from './pages/Admin.jsx';

function useUnread(user) {
  const [n, setN] = useState(0);
  const loc = useLocation();
  useEffect(() => {
    if (!user) return setN(0);
    let alive = true;
    const tick = () => api('/conversations/unread-count').then((d) => alive && setN(d.unread)).catch(() => {});
    tick();
    const t = setInterval(tick, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [user, loc.pathname]);
  return n;
}

export default function App() {
  const { user, logout } = useAuth();
  const unread = useUnread(user);
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/" className="logo">
            <img src="/favicon.svg" alt="" width="32" height="32" />
            <span>IMO<b>MEET</b></span>
          </Link>
          <button className="menu-toggle" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
          <nav className={open ? 'nav open' : 'nav'}>
            <NavLink to="/annonces">Logements</NavLink>
            <Link to="/annonces?kind=demenagement">Reprises</Link>
            <NavLink to="/materiaux">Matériaux</NavLink>
            <NavLink to="/artisans">Artisans & services</NavLink>
            {user && (
              <NavLink to="/messages">
                Messages{unread > 0 && <span className="dot">{unread}</span>}
              </NavLink>
            )}
            {user ? (
              <>
                <NavLink to="/mon-espace">Mon espace</NavLink>
                {user.is_admin ? <NavLink to="/admin" className="admin-link">Admin</NavLink> : null}
                <NotificationBell />
                <button className="link" onClick={logout}>Déconnexion</button>
              </>
            ) : (
              <NavLink to="/connexion">Connexion</NavLink>
            )}
            <Link to="/publier" className="btn btn-accent btn-sm">+ Publier</Link>
          </nav>
        </div>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/annonces" element={<Listings />} />
          <Route path="/annonces/:id" element={<ListingDetail />} />
          <Route path="/publier" element={<RequireAuth><Publish /></RequireAuth>} />
          <Route path="/messages" element={<RequireAuth><Messages /></RequireAuth>} />
          <Route path="/messages/:id" element={<RequireAuth><Messages /></RequireAuth>} />
          <Route path="/materiaux" element={<Market />} />
          <Route path="/artisans" element={<Services />} />
          <Route path="/mon-espace" element={<RequireAuth><Dashboard /></RequireAuth>} />
          <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
          <Route path="/accord/:token" element={<Landlord />} />
          <Route path="/paiement/retour" element={<RequireAuth><PaymentReturn /></RequireAuth>} />
          <Route path="/connexion" element={<Login />} />
          <Route path="/inscription" element={<Register />} />
          <Route path="*" element={<div className="container section"><h2>Page introuvable</h2><Link to="/">Retour à l'accueil</Link></div>} />
        </Routes>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <div>
            <b>IMOMEET</b> · Trouvez, reprenez, emménagez.
            <div className="muted">Vos coordonnées restent privées : échangez par la messagerie IMOMEET, puis débloquez le contact au moment de la visite.</div>
          </div>
          <div className="muted">Paiement Orange Money · MTN MoMo · Moov Money · Wave · Carte</div>
        </div>
      </footer>
    </div>
  );
}
