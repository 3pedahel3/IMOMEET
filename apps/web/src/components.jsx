import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, getMeta, startPayment } from './api.js';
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

/** Bouton « Signaler » : arnaque, demande de paiement hors plateforme, etc. */
export function ReportButton({ type, id, label = 'Signaler' }) {
  const { user } = useAuth();
  const meta = useMeta();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('arnaque');
  const [details, setDetails] = useState('');
  const [done, setDone] = useState(null);
  const [error, setError] = useState(null);
  if (!user) return null;
  if (done) return <span className="muted small">{done}</span>;
  if (!open) return <button className="link report-link" onClick={() => setOpen(true)}>⚑ {label}</button>;
  return (
    <div className="report-box">
      <select value={reason} onChange={(e) => setReason(e.target.value)}>
        {meta && Object.entries(meta.report_reasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <textarea rows={2} placeholder="Précisez (facultatif)" value={details} onChange={(e) => setDetails(e.target.value)} />
      <div className="actions">
        <button className="btn btn-sm btn-accent" onClick={async () => {
          try {
            const r = await api('/reports', { method: 'POST', body: { target_type: type, target_id: id, reason, details } });
            setDone(r.message);
          } catch (e) {
            setError(e);
          }
        }}>Envoyer le signalement</button>
        <button className="btn btn-sm btn-ghost" onClick={() => setOpen(false)}>Annuler</button>
      </div>
      <ErrorBox error={error} />
    </div>
  );
}

/** Cloche de notifications (messages, reprises, paiements, modération). */
export function NotificationBell() {
  const { user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [data, setData] = useState({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    const tick = () => api('/notifications').then((d) => alive && setData(d)).catch(() => {});
    tick();
    const t = setInterval(tick, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [user, loc.pathname]);
  useEffect(() => setOpen(false), [loc.pathname]);
  if (!user) return null;
  const openItem = async (n) => {
    if (!n.read_at) await api(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => {});
    setOpen(false);
    if (n.link) nav(n.link);
  };
  return (
    <div className="bell">
      <button className="link" onClick={() => setOpen(!open)} aria-label="Notifications">
        🔔{data.unread > 0 && <span className="dot">{data.unread}</span>}
      </button>
      {open && (
        <div className="bell-menu">
          <div className="row-between">
            <b>Notifications</b>
            {data.unread > 0 && <button className="link small" onClick={async () => { await api('/notifications/read-all', { method: 'POST' }); setData({ ...data, unread: 0, items: data.items.map((n) => ({ ...n, read_at: n.read_at || 'now' })) }); }}>Tout marquer comme lu</button>}
          </div>
          {data.items.length === 0 ? <p className="muted small">Aucune notification.</p> : data.items.map((n) => (
            <button key={n.id} className={n.read_at ? 'notif' : 'notif unread'} onClick={() => openItem(n)}>
              <b>{n.title}</b>
              {n.body && <span className="small muted">{n.body}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
