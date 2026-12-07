import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, qs } from '../api.js';
import { ListingCard, useMeta } from '../components.jsx';

export default function Home() {
  const meta = useMeta();
  const nav = useNavigate();
  const [q, setQ] = useState({ kind: '', commune: '', max_price: '' });
  const [moves, setMoves] = useState([]);
  const [recent, setRecent] = useState([]);
  const [stats, setStats] = useState([]);

  useEffect(() => {
    api('/listings?kind=demenagement&sort=demenagement_proche&limit=4').then((d) => setMoves(d.items)).catch(() => {});
    api('/listings?limit=8').then((d) => setRecent(d.items)).catch(() => {});
    api('/listings/stats/communes').then(setStats).catch(() => {});
  }, []);

  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>Le logement que quelqu'un libère est peut-être le vôtre.</h1>
          <p>
            Reprenez un logement dès le départ de l'occupant, avec sa caution, en accord avec le propriétaire.
            Trouvez aussi des locations, des matériaux et des artisans près de chez vous.
          </p>
          <form
            className="searchbar"
            onSubmit={(e) => {
              e.preventDefault();
              nav(`/annonces${qs(q)}`);
            }}
          >
            <select value={q.kind} onChange={(e) => setQ({ ...q, kind: e.target.value })} aria-label="Type d'offre">
              <option value="">Toutes les offres</option>
              {meta && Object.entries(meta.listing_kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={q.commune} onChange={(e) => setQ({ ...q, commune: e.target.value })} aria-label="Commune">
              <option value="">Toutes les communes</option>
              {meta && Object.keys(meta.zones).map((c) => <option key={c}>{c}</option>)}
            </select>
            <input type="number" min="0" step="5000" placeholder="Loyer max (FCFA)" value={q.max_price} onChange={(e) => setQ({ ...q, max_price: e.target.value })} />
            <button className="btn btn-accent">Rechercher</button>
          </form>
        </div>
      </section>

      <section className="container section">
        <div className="features-grid">
          <Link to="/annonces?kind=demenagement" className="feature">
            <b>Reprise de logement</b>
            <span>Le locataire part, vous reprenez le bail et sa caution avec l'accord du propriétaire. Caution sécurisée par IMOMEET.</span>
          </Link>
          <Link to="/annonces?kind=location" className="feature">
            <b>Locations & constructions neuves</b>
            <span>Publiées par des propriétaires et des démarcheurs, filtrées par commune, quartier et budget.</span>
          </Link>
          <Link to="/annonces?virtual_tour=1" className="feature">
            <b>Visite virtuelle</b>
            <span>Visitez depuis votre bureau avant de vous déplacer. Accès payant, sans perdre une journée de travail.</span>
          </Link>
          <Link to="/artisans" className="feature">
            <b>Artisans disponibles</b>
            <span>Plombiers, électriciens, menuisiers, nettoyage : voyez qui est disponible aujourd'hui dans votre commune.</span>
          </Link>
        </div>
      </section>

      {moves.length > 0 && (
        <section className="container section">
          <div className="section-head">
            <h2>Ils déménagent bientôt</h2>
            <Link to="/annonces?kind=demenagement">Tout voir →</Link>
          </div>
          <div className="grid">{moves.map((l) => <ListingCard key={l.id} l={l} meta={meta} />)}</div>
        </section>
      )}

      {stats.length > 0 && (
        <section className="container section">
          <h2>Par commune</h2>
          <div className="commune-list">
            {stats.map((s) => (
              <Link key={s.commune} to={`/annonces?commune=${encodeURIComponent(s.commune)}`} className="commune">
                <b>{s.commune}</b>
                <span>{s.count} offre{s.count > 1 ? 's' : ''}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="container section">
        <div className="section-head">
          <h2>Dernières offres</h2>
          <Link to="/annonces">Tout voir →</Link>
        </div>
        <div className="grid">{recent.map((l) => <ListingCard key={l.id} l={l} meta={meta} />)}</div>
      </section>

      <section className="container section how">
        <h2>Comment ça marche</h2>
        <ol className="steps">
          <li><b>Cherchez</b> par commune, quartier, budget et équipements.</li>
          <li><b>Discutez</b> anonymement via la messagerie IMOMEET : aucun numéro n'est partagé.</li>
          <li><b>Débloquez le contact</b> au moment d'organiser la visite (paiement mobile money).</li>
          <li><b>Reprenez le logement</b> : le propriétaire valide, la caution est sécurisée puis reversée à la remise des clés.</li>
        </ol>
      </section>
    </>
  );
}
