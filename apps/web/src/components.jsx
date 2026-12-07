import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { getMeta, startPayment } from './api.js';
import { useAuth } from './auth.jsx';
import { fcfa, moveOutLabel, priceSuffix } from './format.js';

export function useMeta() {
  const [meta, setMeta] = useState(null);
  useEffect(() => {
    getMeta().then(setMeta).catch(() => {});
  }, []);
  return meta;
}

export function RequireAuth({ children }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to={`/connexion?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return children;
}

export const Loading = () => <div className="loading">Chargement…</div>;

export const ErrorBox = ({ error }) => (error ? <div className="alert error">{String(error.message || error)}</div> : null);

const KIND_BADGE = {
  demenagement: ['Reprise', 'badge-orange'],
  location: ['Location', 'badge-green'],
  vente: ['Vente', 'badge-blue'],
  nouvelle_construction: ['Neuf', 'badge-purple'],
};

export function Placeholder({ label }) {
  return (
    <div className="placeholder">
      <svg viewBox="0 0 64 64" width="48" height="48" aria-hidden="true">
        <path d="M10 32 32 13l22 19v19a3 3 0 0 1-3 3H39V40H25v14H13a3 3 0 0 1-3-3z" fill="currentColor" />
      </svg>
      {label && <span>{label}</span>}
    </div>
  );
}

export function ListingCard({ l, meta }) {
  const [label, cls] = KIND_BADGE[l.kind] || ['', ''];
  return (
    <Link to={`/annonces/${l.id}`} className="card listing-card">
      <div className="card-media">
        {l.cover ? <img src={l.cover} alt="" loading="lazy" /> : <Placeholder label={meta?.property_types[l.property_type]} />}
        <span className={`badge ${cls}`}>{label}</span>
        {l.has_virtual_tour && <span className="badge badge-dark badge-right">Visite virtuelle</span>}
      </div>
      <div className="card-body">
        <div className="price">{fcfa(l.price)}<small>{priceSuffix(l.kind)}</small></div>
        <h3>{l.title}</h3>
        <div className="muted">{l.quartier ? `${l.quartier}, ` : ''}{l.commune}</div>
        <div className="chips">
          {meta && <span>{meta.property_types[l.property_type]}</span>}
          {l.bedrooms > 0 && <span>{l.bedrooms} ch.</span>}
          {l.surface && <span>{l.surface} m²</span>}
          {l.furnished && <span>Meublé</span>}
        </div>
        {l.kind === 'demenagement' && (
          <div className="moveout">
            {moveOutLabel(l.move_out_date)}{l.deposit_amount ? ` · caution à reprendre : ${fcfa(l.deposit_amount)}` : ''}
          </div>
        )}
      </div>
    </Link>
  );
}

/** Bouton de paiement : redirige vers la page mobile money (Orange, MTN, Moov, Wave) ou carte. */
export function PayButton({ path = '/payments', body, children, className = 'btn btn-accent' }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!user) {
    return <Link className={className} to={`/connexion?next=${encodeURIComponent(window.location.pathname)}`}>{children}</Link>;
  }
  return (
    <>
      <button
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await startPayment(path, body);
          } catch (e) {
            setError(e);
            setBusy(false);
          }
        }}
      >
        {busy ? 'Redirection vers le paiement…' : children}
      </button>
      <ErrorBox error={error} />
    </>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}
