import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api, qs } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Empty, ErrorBox, Loading, useMeta } from '../components.jsx';
import { fcfa, time } from '../format.js';

const TABS = [
  ['dashboard', 'Tableau de bord'],
  ['reports', 'Signalements'],
  ['users', 'Membres'],
  ['listings', 'Annonces'],
  ['takeovers', 'Reprises & cautions'],
  ['payments', 'Paiements'],
  ['market', 'Matériaux & services'],
  ['settings', 'Tarifs'],
  ['logs', 'Journal'],
];
const PURPOSE = { contact_unlock: 'Déblocage de contact', virtual_tour: 'Visite virtuelle', caution: 'Caution (séquestre)' };

function useAdmin(path, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const reload = () => api(path).then(setData).catch(setError);
  useEffect(() => {
    setData(null);
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  return { data, error, reload };
}

function Kpi({ label, value, hint, tone }) {
  return (
    <div className={`kpi ${tone || ''}`}>
      <span>{label}</span>
      <b>{value}</b>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Dashboard({ meta, go }) {
  const { data: s, error } = useAdmin('/admin/stats');
  if (error) return <ErrorBox error={error} />;
  if (!s) return <Loading />;
  const max = Math.max(1, ...s.revenue.last_30_days.map((d) => d.total));
  return (
    <>
      <div className="kpis">
        <Kpi label="Revenus IMOMEET" value={fcfa(s.revenue.total)} hint={`frais ${fcfa(s.revenue.fees_total)} + commissions ${fcfa(s.revenue.caution_commission)}`} />
        <Kpi label="Cautions en séquestre" value={fcfa(s.escrow.held)} hint={`${s.takeovers_active} reprises en cours`} />
        <Kpi label="Reversements à faire" value={fcfa(s.escrow.payouts_pending)} hint={`${s.escrow.payouts_pending_count} en attente`} tone={s.escrow.payouts_pending_count ? 'warn' : ''} />
        <Kpi label="Signalements ouverts" value={s.reports_open} tone={s.reports_open ? 'danger' : ''} />
        <Kpi label="Membres" value={s.users.total} hint={`+${s.users.new_7d} cette semaine · ${s.users.suspended} suspendus`} />
        <Kpi label="Annonces actives" value={s.listings.active} hint={`${s.listings.suspended} suspendues`} />
        <Kpi label="Matériaux / services" value={`${s.products} / ${s.services}`} />
        <Kpi label="Conversations" value={s.conversations} hint={`${s.messages_masked} messages avec coordonnées masquées`} />
      </div>
      <div className="admin-grid">
        <div className="panel">
          <h3>Revenus des 30 derniers jours (hors cautions)</h3>
          {s.revenue.last_30_days.length === 0 ? <p className="muted">Aucun paiement sur la période.</p> : (
            <div className="bars">
              {s.revenue.last_30_days.map((d) => (
                <div key={d.day} className="bar" title={`${d.day} : ${fcfa(d.total)}`}>
                  <div style={{ height: `${(d.total / max) * 100}%` }} />
                  <span>{d.day.slice(8)}</span>
                </div>
              ))}
            </div>
          )}
          <table className="table compact">
            <tbody>{s.revenue.by_purpose.map((r) => <tr key={r.purpose}><td>{PURPOSE[r.purpose]}</td><td>{r.count}</td><td>{fcfa(r.total)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="panel">
          <h3>Annonces actives par commune</h3>
          <table className="table compact"><tbody>{s.listings.by_commune.map((c) => <tr key={c.commune}><td>{c.commune}</td><td>{c.count}</td></tr>)}</tbody></table>
          <h3>Par type d'offre</h3>
          <table className="table compact"><tbody>{s.listings.by_kind.map((c) => <tr key={c.kind}><td>{meta.listing_kinds[c.kind]}</td><td>{c.count}</td></tr>)}</tbody></table>
          <h3>Membres par profil</h3>
          <table className="table compact"><tbody>{s.users.by_role.map((c) => <tr key={c.role}><td>{meta.user_roles[c.role]}</td><td>{c.count}</td></tr>)}</tbody></table>
        </div>
      </div>
      {(s.reports_open > 0 || s.escrow.payouts_pending_count > 0) && (
        <div className="actions">
          {s.reports_open > 0 && <button className="btn btn-accent" onClick={() => go('reports')}>Traiter les signalements</button>}
          {s.escrow.payouts_pending_count > 0 && <button className="btn btn-primary" onClick={() => go('takeovers')}>Reverser les cautions</button>}
        </div>
      )}
    </>
  );
}

function Reports() {
  const [status, setStatus] = useState('ouvert');
  const { data, error, reload } = useAdmin(`/admin/reports?status=${status}`);
  const [notes, setNotes] = useState({});
  const decide = async (r, newStatus, action) => {
    await api(`/admin/reports/${r.id}`, { method: 'PATCH', body: { status: newStatus, action, admin_note: notes[r.id] } });
    reload();
  };
  return (
    <>
      <div className="toolbar">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ouvert">Ouverts</option><option value="traite">Traités</option><option value="rejete">Rejetés</option><option value="tous">Tous</option>
        </select>
      </div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : data.length === 0 ? <Empty>Aucun signalement.</Empty> : data.map((r) => (
        <div key={r.id} className="panel">
          <div className="row-between">
            <div>
              <b>{r.reason_label}</b> · <span className="muted">{r.target_type} #{r.target_id}</span>
              <div className="small">{r.target?.label || 'Élément supprimé'}{r.target?.status ? ` (${r.target.status})` : ''}</div>
            </div>
            <span className="muted small">par {r.reporter} · {time(r.created_at)}</span>
          </div>
          {r.details && <p className="small">« {r.details} »</p>}
          {r.target_type === 'listing' && <Link className="small" to={`/annonces/${r.target_id}`} target="_blank">Voir l'annonce</Link>}
          {r.target?.messages && (
            <div className="admin-messages">
              {r.target.messages.map((m, i) => <div key={i} className="small"><b>{m.pseudo}</b> ({time(m.created_at)}) : {m.body}{m.masked ? ' [masqué]' : ''}</div>)}
            </div>
          )}
          {r.status === 'ouvert' ? (
            <>
              <input placeholder="Note de modération (envoyée au signaleur)" value={notes[r.id] || ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
              <div className="actions">
                <button className="btn btn-sm btn-accent" onClick={() => decide(r, 'traite', 'suspend_target')}>Suspendre l'élément signalé</button>
                <button className="btn btn-sm btn-primary" onClick={() => decide(r, 'traite')}>Marquer traité</button>
                <button className="btn btn-sm btn-ghost" onClick={() => decide(r, 'rejete')}>Rejeter</button>
              </div>
            </>
          ) : <p className="small muted">Statut : {r.status}{r.admin_note ? ` · ${r.admin_note}` : ''}</p>}
        </div>
      ))}
    </>
  );
}

function Users({ meta }) {
  const [filters, setFilters] = useState({ q: '', status: '', role: '' });
  const { data, error, reload } = useAdmin(`/admin/users${qs(filters)}`);
  const patch = async (u, body) => {
    if (body.status === 'suspended' && !window.confirm(`Suspendre ${u.pseudo} ? Ses annonces seront retirées.`)) return;
    try {
      await api(`/admin/users/${u.id}`, { method: 'PATCH', body });
      reload();
    } catch (e) {
      alert(e.message);
    }
  };
  return (
    <>
      <div className="toolbar">
        <input placeholder="Nom, pseudo, téléphone…" onKeyDown={(e) => e.key === 'Enter' && setFilters({ ...filters, q: e.target.value })} />
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">Tous statuts</option><option value="active">Actifs</option><option value="suspended">Suspendus</option></select>
        <select value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })}><option value="">Tous profils</option>{Object.entries(meta.user_roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : (
        <div className="table-wrap">
          <p className="muted small">{data.total} membre(s)</p>
          <table className="table">
            <thead><tr><th>Membre</th><th>Téléphone</th><th>Profil</th><th>Annonces</th><th>Signalé</th><th>Inscrit</th><th>Statut</th><th /></tr></thead>
            <tbody>{data.items.map((u) => (
              <tr key={u.id} className={u.status === 'suspended' ? 'row-muted' : ''}>
                <td><b>{u.name}</b><div className="muted small">{u.pseudo}{u.is_admin ? ' · admin' : ''}</div></td>
                <td>{u.phone}</td>
                <td><select value={u.role} onChange={(e) => patch(u, { role: e.target.value })}>{Object.entries(meta.user_roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                <td>{u.listings}</td>
                <td>{u.reports || ''}</td>
                <td className="small">{time(u.created_at)}</td>
                <td><span className={`status ${u.status === 'active' ? 'on' : 'off'}`}>{u.status === 'active' ? 'Actif' : 'Suspendu'}</span></td>
                <td>{u.status === 'active'
                  ? <button className="btn btn-sm btn-ghost" onClick={() => patch(u, { status: 'suspended' })}>Suspendre</button>
                  : <button className="btn btn-sm btn-primary" onClick={() => patch(u, { status: 'active' })}>Réactiver</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Listings({ meta }) {
  const [filters, setFilters] = useState({ q: '', status: '', kind: '' });
  const { data, error, reload } = useAdmin(`/admin/listings${qs(filters)}`);
  const patch = async (l, body) => {
    if (body.status === 'suspendue') {
      const note = window.prompt('Motif de la suspension (envoyé à l’annonceur) :', 'Annonce non conforme');
      if (note === null) return;
      body.moderation_note = note;
    }
    await api(`/admin/listings/${l.id}`, { method: 'PATCH', body });
    reload();
  };
  return (
    <>
      <div className="toolbar">
        <input placeholder="Titre, commune, pseudo…" onKeyDown={(e) => e.key === 'Enter' && setFilters({ ...filters, q: e.target.value })} />
        <select value={filters.kind} onChange={(e) => setFilters({ ...filters, kind: e.target.value })}><option value="">Toutes offres</option>{Object.entries(meta.listing_kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">Tous statuts</option>{['active', 'reservee', 'louee', 'archivee', 'suspendue'].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : (
        <div className="table-wrap">
          <p className="muted small">{data.total} annonce(s)</p>
          <table className="table">
            <thead><tr><th>Annonce</th><th>Annonceur</th><th>Prix</th><th>Vues</th><th>Signal.</th><th>Statut</th><th /></tr></thead>
            <tbody>{data.items.map((l) => (
              <tr key={l.id} className={l.status === 'suspendue' ? 'row-muted' : ''}>
                <td><Link to={`/annonces/${l.id}`} target="_blank">{l.title}</Link><div className="muted small">{meta.listing_kinds[l.kind]} · {l.quartier} {l.commune}{l.featured ? ' · ★ en avant' : ''}</div></td>
                <td className="small">{l.owner_name}<div className="muted">{l.owner_pseudo} · {l.owner_phone}</div></td>
                <td>{fcfa(l.price)}</td>
                <td>{l.views}</td>
                <td>{l.open_reports || ''}</td>
                <td>{l.status}{l.moderation_note && <div className="muted small">{l.moderation_note}</div>}</td>
                <td className="nowrap">
                  <button className="btn btn-sm btn-ghost" title="Mettre en avant en tête des résultats" onClick={() => patch(l, { featured: !l.featured })}>{l.featured ? '★ Retirer' : '☆ En avant'}</button>{' '}
                  {l.status === 'suspendue'
                    ? <button className="btn btn-sm btn-primary" onClick={() => patch(l, { status: 'active' })}>Rétablir</button>
                    : <button className="btn btn-sm btn-ghost" onClick={() => patch(l, { status: 'suspendue' })}>Suspendre</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Takeovers() {
  const [payout, setPayout] = useState('');
  const { data, error, reload } = useAdmin(`/admin/takeovers${qs({ payout })}`);
  const act = async (t, kind) => {
    const reference = window.prompt(kind === 'payout'
      ? `Reversement de ${fcfa(t.payout_amount)} à ${t.outgoing_name} (${t.outgoing_phone}).\nRéférence de la transaction (Orange Money, Wave…) :`
      : `Remboursement de ${fcfa(t.deposit_amount)} à ${t.applicant_name} (${t.applicant_phone}).\nRéférence du remboursement :`);
    if (!reference) return;
    try {
      await api(`/admin/takeovers/${t.id}/${kind}`, { method: 'POST', body: { reference } });
      reload();
    } catch (e) {
      alert(e.message);
    }
  };
  return (
    <>
      <div className="toolbar">
        <select value={payout} onChange={(e) => setPayout(e.target.value)}>
          <option value="">Toutes les reprises</option><option value="pending">Reversements à faire</option><option value="paid">Reversées</option><option value="refunded">Remboursées</option>
        </select>
      </div>
      <p className="muted small">Quand le nouveau locataire confirme la remise des clés, reversez la caution au locataire sortant (montant net de commission) puis enregistrez la référence ici.</p>
      <ErrorBox error={error} />
      {!data ? <Loading /> : data.length === 0 ? <Empty>Aucune reprise.</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Logement</th><th>Sortant</th><th>Repreneur</th><th>Caution</th><th>Statut</th><th>Reversement</th><th /></tr></thead>
            <tbody>{data.map((t) => (
              <tr key={t.id}>
                <td>{t.listing_title}<div className="muted small">{t.commune} · màj {time(t.updated_at)}</div></td>
                <td className="small">{t.outgoing_name}<div className="muted">{t.outgoing_phone}</div></td>
                <td className="small">{t.applicant_name}<div className="muted">{t.applicant_phone}</div></td>
                <td className="small">{fcfa(t.deposit_amount)}{t.commission_amount != null && <div className="muted">net {fcfa(t.payout_amount)} · com. {fcfa(t.commission_amount)}</div>}</td>
                <td className="small">{t.status_label}</td>
                <td className="small">{{ none: '—', pending: 'À faire', paid: `Fait (${t.payout_reference})`, refunded: `Remboursé (${t.payout_reference})` }[t.payout_status]}</td>
                <td className="nowrap">
                  {t.payout_status === 'pending' && <button className="btn btn-sm btn-primary" onClick={() => act(t, 'payout')}>Enregistrer le reversement</button>}
                  {t.status === 'caution_sequestree' && <button className="btn btn-sm btn-ghost" onClick={() => act(t, 'refund')}>Rembourser le repreneur</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Payments() {
  const [filters, setFilters] = useState({ status: '', purpose: '' });
  const { data, error } = useAdmin(`/admin/payments${qs(filters)}`);
  return (
    <>
      <div className="toolbar">
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">Tous statuts</option><option value="paid">Payés</option><option value="pending">En attente</option><option value="failed">Échoués</option></select>
        <select value={filters.purpose} onChange={(e) => setFilters({ ...filters, purpose: e.target.value })}><option value="">Tous objets</option>{Object.entries(PURPOSE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : (
        <div className="table-wrap">
          <p className="muted small">{data.total} paiement(s)</p>
          <table className="table">
            <thead><tr><th>Date</th><th>Membre</th><th>Objet</th><th>Montant</th><th>Moyen</th><th>Référence</th><th>Statut</th></tr></thead>
            <tbody>{data.items.map((p) => (
              <tr key={p.id}>
                <td className="small">{time(p.created_at)}</td>
                <td className="small">{p.pseudo}<div className="muted">{p.phone}</div></td>
                <td className="small">{PURPOSE[p.purpose]} <span className="muted">({p.context_type} #{p.context_id})</span></td>
                <td>{fcfa(p.amount)}</td>
                <td className="small">{p.method || '—'}<div className="muted">{p.provider}</div></td>
                <td className="small">{p.transaction_id}</td>
                <td><span className={`status ${p.status === 'paid' ? 'on' : 'off'}`}>{{ paid: 'Payé', pending: 'En attente', failed: 'Échoué' }[p.status]}</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Market({ meta }) {
  const { data, error, reload } = useAdmin('/admin/market');
  const patch = async (type, id, status) => {
    await api(`/admin/market/${type}/${id}`, { method: 'PATCH', body: { status } });
    reload();
  };
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  return (
    <div className="admin-grid">
      <div className="panel">
        <h3>Matériaux ({data.products.length})</h3>
        <table className="table compact"><tbody>{data.products.map((p) => (
          <tr key={p.id} className={p.status !== 'active' ? 'row-muted' : ''}>
            <td>{p.title}<div className="muted small">{meta.product_categories[p.category]} · {p.commune} · {p.seller}</div></td>
            <td>{fcfa(p.price)}</td>
            <td>{p.status === 'active' ? <button className="btn btn-sm btn-ghost" onClick={() => patch('product', p.id, 'archivee')}>Retirer</button> : <button className="btn btn-sm btn-primary" onClick={() => patch('product', p.id, 'active')}>Rétablir</button>}</td>
          </tr>
        ))}</tbody></table>
      </div>
      <div className="panel">
        <h3>Artisans & prestataires ({data.services.length})</h3>
        <table className="table compact"><tbody>{data.services.map((s) => (
          <tr key={s.id} className={s.status !== 'active' ? 'row-muted' : ''}>
            <td>{s.title}<div className="muted small">{meta.service_trades[s.trade]} · {s.provider} · {s.available_now ? 'disponible' : 'indisponible'}</div></td>
            <td>{s.status === 'active' ? <button className="btn btn-sm btn-ghost" onClick={() => patch('service', s.id, 'archivee')}>Retirer</button> : <button className="btn btn-sm btn-primary" onClick={() => patch('service', s.id, 'active')}>Rétablir</button>}</td>
          </tr>
        ))}</tbody></table>
      </div>
    </div>
  );
}

const FEE_LABELS = {
  contact_listing: 'Déblocage du contact d’une annonce (FCFA)',
  contact_service: 'Déblocage du contact d’un artisan / prestataire (FCFA)',
  contact_product: 'Déblocage du contact d’un vendeur de matériaux (FCFA)',
  virtual_tour_default: 'Visite virtuelle, prix par défaut (FCFA)',
  caution_commission_percent: 'Commission IMOMEET sur les cautions (%)',
};

function Settings() {
  const { data, error } = useAdmin('/admin/settings');
  const [fees, setFees] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    if (data) setFees(data.fees);
  }, [data]);
  if (error) return <ErrorBox error={error} />;
  if (!fees) return <Loading />;
  return (
    <form className="panel form narrow-form" onSubmit={async (e) => {
      e.preventDefault();
      try {
        const r = await api('/admin/settings', { method: 'PUT', body: { fees } });
        setFees(r.fees);
        setMsg('Tarifs enregistrés : ils s’appliquent immédiatement.');
      } catch (err) {
        setMsg(err.message);
      }
    }}>
      <p className="muted small">Mode de paiement actuel : <b>{data.payment_provider === 'simulation' ? 'simulation (aucun débit réel)' : data.payment_provider}</b></p>
      {Object.entries(FEE_LABELS).map(([k, label]) => (
        <label key={k} className="field"><span>{label}</span><input type="number" min="0" value={fees[k]} onChange={(e) => setFees({ ...fees, [k]: e.target.value })} /></label>
      ))}
      <button className="btn btn-primary">Enregistrer</button>
      {msg && <div className="alert info">{msg}</div>}
    </form>
  );
}

function Logs() {
  const { data, error } = useAdmin('/admin/logs');
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (!data.length) return <Empty>Aucune action enregistrée.</Empty>;
  return (
    <table className="table">
      <thead><tr><th>Date</th><th>Administrateur</th><th>Action</th><th>Cible</th><th>Détails</th></tr></thead>
      <tbody>{data.map((l) => <tr key={l.id}><td className="small">{time(l.created_at)}</td><td>{l.admin}</td><td>{l.action}</td><td>{l.target}</td><td className="small muted">{l.details}</td></tr>)}</tbody>
    </table>
  );
}

export default function Admin() {
  const { user } = useAuth();
  const meta = useMeta();
  const [tab, setTab] = useState(window.location.hash.slice(1) || 'dashboard');
  if (!user.is_admin) return <Navigate to="/" replace />;
  if (!meta) return <Loading />;
  const go = (t) => {
    setTab(t);
    window.history.replaceState(null, '', `#${t}`);
  };
  return (
    <div className="container section admin">
      <h1>Administration IMOMEET</h1>
      <div className="tabs">{TABS.map(([k, v]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => go(k)}>{v}</button>)}</div>
      {tab === 'dashboard' && <Dashboard meta={meta} go={go} />}
      {tab === 'reports' && <Reports />}
      {tab === 'users' && <Users meta={meta} />}
      {tab === 'listings' && <Listings meta={meta} />}
      {tab === 'takeovers' && <Takeovers />}
      {tab === 'payments' && <Payments />}
      {tab === 'market' && <Market meta={meta} />}
      {tab === 'settings' && <Settings />}
      {tab === 'logs' && <Logs />}
    </div>
  );
}
