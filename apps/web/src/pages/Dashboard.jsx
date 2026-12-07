import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, startPayment } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Empty, ErrorBox, ListingCard, Loading, useMeta } from '../components.jsx';
import { date, fcfa, time } from '../format.js';

const TABS = [
  ['annonces', 'Mes annonces'],
  ['reprises', 'Reprises de logement'],
  ['services', 'Mes services'],
  ['articles', 'Mes articles'],
  ['favoris', 'Favoris'],
  ['paiements', 'Paiements'],
  ['profil', 'Profil'],
];

const STEP_ORDER = ['demandee', 'acceptee', 'approuvee', 'caution_sequestree', 'finalisee'];
const STEP_LABEL = ['Demande', 'Accord du sortant', 'Accord du propriétaire', 'Caution sécurisée', 'Clés remises'];

function Takeover({ t, reload }) {
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const act = async (action) => {
    setError(null);
    try {
      if (action === 'pay') return await startPayment(`/takeovers/${t.id}/pay`);
      await api(`/takeovers/${t.id}/${action}`, { method: 'POST' });
      reload();
    } catch (e) {
      setError(e);
    }
  };
  const idx = STEP_ORDER.indexOf(t.status);
  return (
    <div className="panel takeover">
      <div className="row-between">
        <div>
          <Link to={`/annonces/${t.listing.id}`}><b>{t.listing.title}</b></Link>
          <div className="muted small">{t.listing.commune} · {t.role === 'sortant' ? `Demandeur : ${t.applicant.pseudo}` : `Locataire sortant : ${t.outgoing.pseudo}`} · caution {fcfa(t.deposit_amount)}</div>
        </div>
        <span className="badge static badge-dark">{t.role === 'sortant' ? 'Je pars' : 'Je reprends'}</span>
      </div>
      {idx >= 0 ? (
        <ol className="progress">
          {STEP_LABEL.map((s, i) => <li key={s} className={i <= idx ? 'done' : ''}>{s}</li>)}
        </ol>
      ) : <p className="alert warn small">{t.status_label}</p>}
      <p className="small"><b>{t.status_label}</b></p>
      {t.message && <p className="small muted">« {t.message} »</p>}
      {t.landlord_comment && <p className="small">Commentaire du propriétaire : « {t.landlord_comment} »</p>}

      {t.role === 'sortant' && t.status === 'demandee' && (
        <div className="actions">
          <button className="btn btn-primary btn-sm" onClick={() => act('accept')}>Accepter ce repreneur</button>
          <button className="btn btn-ghost btn-sm" onClick={() => act('refuse')}>Refuser</button>
        </div>
      )}
      {t.role === 'sortant' && t.landlord_link && (
        <div className="alert info small">
          Envoyez ce lien à votre propriétaire (SMS, WhatsApp) pour qu'il valide la reprise :
          <div className="copy">
            <input readOnly value={t.landlord_link} onFocus={(e) => e.target.select()} />
            <button className="btn btn-sm btn-primary" onClick={() => { navigator.clipboard?.writeText(t.landlord_link); setCopied(true); }}>{copied ? 'Copié' : 'Copier'}</button>
          </div>
        </div>
      )}
      {t.role === 'entrant' && t.status === 'approuvee' && (
        <div className="actions">
          <button className="btn btn-accent btn-sm" onClick={() => act('pay')}>Verser la caution ({fcfa(t.deposit_amount)})</button>
          <button className="btn btn-ghost btn-sm" onClick={() => act('cancel')}>Annuler</button>
        </div>
      )}
      {t.role === 'entrant' && ['demandee', 'acceptee'].includes(t.status) && (
        <button className="btn btn-ghost btn-sm" onClick={() => act('cancel')}>Annuler ma demande</button>
      )}
      {t.role === 'entrant' && t.status === 'caution_sequestree' && (
        <div className="actions">
          <span className="small">Votre caution est sécurisée. Confirmez quand vous avez reçu les clés :</span>
          <button className="btn btn-primary btn-sm" onClick={() => act('confirm-keys')}>J'ai reçu les clés</button>
        </div>
      )}
      {t.role === 'sortant' && t.status === 'caution_sequestree' && (
        <p className="small">La caution est versée. Vous recevrez {fcfa(t.payout_amount)} dès que le repreneur confirme la remise des clés.</p>
      )}
      {t.status === 'finalisee' && t.role === 'sortant' && <p className="small">Montant reversé : {fcfa(t.payout_amount)} (commission IMOMEET : {fcfa(t.commission_amount)}).</p>}
      <ErrorBox error={error} />
    </div>
  );
}

function MyServices({ meta }) {
  const [items, setItems] = useState(null);
  const load = () => api('/services?mine=1').then(setItems);
  useEffect(() => {
    load();
  }, []);
  const patch = async (s, body) => {
    await api(`/services/${s.id}`, { method: 'PATCH', body });
    load();
  };
  if (!items) return <Loading />;
  if (!items.length) return <Empty>Vous ne proposez pas encore de services. <Link to="/artisans">Proposer mes services</Link></Empty>;
  return items.map((s) => (
    <div key={s.id} className="panel">
      <div className="row-between">
        <b>{s.title}</b>
        <span className={s.available_now ? 'status on' : 'status off'}>{s.available_now ? 'Disponible' : 'Indisponible'}</span>
      </div>
      <div className="muted small">{meta.service_trades[s.trade]} · {s.communes.join(', ')}</div>
      <div className="day-picker">
        {Object.entries(meta.week_days).map(([k, v]) => (
          <button key={k} className={s.days.includes(k) ? 'active' : ''} onClick={() => patch(s, { days: s.days.includes(k) ? s.days.filter((d) => d !== k) : [...s.days, k] })}>{v.slice(0, 3)}</button>
        ))}
      </div>
      <div className="actions">
        <button className="btn btn-sm btn-primary" onClick={() => patch(s, { available_now: !s.available_now, unavailable_until: '' })}>
          {s.available_now ? 'Me mettre indisponible' : 'Me rendre disponible'}
        </button>
        <label className="small">Absent jusqu'au <input type="date" value={s.unavailable_until || ''} onChange={(e) => patch(s, { unavailable_until: e.target.value })} /></label>
      </div>
    </div>
  ));
}

export default function Dashboard() {
  const meta = useMeta();
  const { user, setUser } = useAuth();
  const loc = useLocation();
  const [tab, setTab] = useState(loc.hash.slice(1) || 'annonces');
  const [data, setData] = useState({});
  const [error, setError] = useState(null);

  const load = async (t = tab) => {
    setError(null);
    try {
      if (t === 'annonces') setData((d) => ({ ...d, annonces: null }));
      const map = {
        annonces: '/me/listings', reprises: '/takeovers', articles: '/products?mine=1', favoris: '/me/favorites', paiements: '/payments',
      };
      if (map[t]) {
        const r = await api(map[t]);
        setData((d) => ({ ...d, [t]: r }));
      }
    } catch (e) {
      setError(e);
    }
  };
  useEffect(() => {
    load(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  if (!meta) return <Loading />;

  const PURPOSE = { contact_unlock: 'Déblocage de contact', virtual_tour: 'Visite virtuelle', caution: 'Caution (séquestre)' };
  const d = data[tab];

  return (
    <div className="container section">
      <h1>Mon espace</h1>
      <p className="muted">Pseudo public : <b>{user.pseudo}</b> · {meta.user_roles[user.role]}</p>
      <div className="tabs">
        {TABS.map(([k, v]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => { setTab(k); window.history.replaceState(null, '', `#${k}`); }}>{v}</button>)}
      </div>
      <ErrorBox error={error} />

      {tab === 'annonces' && (!d ? <Loading /> : d.length ? <div className="grid">{d.map((l) => <ListingCard key={l.id} l={l} meta={meta} />)}</div> : <Empty>Aucune annonce. <Link to="/publier">Publier une annonce</Link></Empty>)}
      {tab === 'reprises' && (!d ? <Loading /> : d.length ? d.map((t) => <Takeover key={t.id} t={t} reload={() => load('reprises')} />) : <Empty>Aucune reprise en cours. Les annonces « Reprise » permettent de reprendre un logement et sa caution.</Empty>)}
      {tab === 'services' && <MyServices meta={meta} />}
      {tab === 'articles' && (!d ? <Loading /> : d.length ? (
        <table className="table">
          <thead><tr><th>Article</th><th>Prix</th><th>Statut</th><th /></tr></thead>
          <tbody>{d.map((p) => (
            <tr key={p.id}>
              <td>{p.title}</td><td>{fcfa(p.price)} / {p.unit}</td><td>{p.status}</td>
              <td>{p.status === 'active' && <button className="btn btn-ghost btn-sm" onClick={async () => { await api(`/products/${p.id}`, { method: 'PATCH', body: { status: 'vendu' } }); load('articles'); }}>Marquer vendu</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      ) : <Empty>Aucun article. <Link to="/materiaux">Vendre un article</Link></Empty>)}
      {tab === 'favoris' && (!d ? <Loading /> : d.length ? <div className="grid">{d.map((l) => <ListingCard key={l.id} l={l} meta={meta} />)}</div> : <Empty>Aucun favori.</Empty>)}
      {tab === 'paiements' && (!d ? <Loading /> : d.length ? (
        <table className="table">
          <thead><tr><th>Date</th><th>Objet</th><th>Montant</th><th>Moyen</th><th>Statut</th></tr></thead>
          <tbody>{d.map((p) => (
            <tr key={p.id}><td>{time(p.created_at)}</td><td>{PURPOSE[p.purpose]}</td><td>{fcfa(p.amount)}</td><td>{p.method || '—'}</td>
              <td><span className={`status ${p.status === 'paid' ? 'on' : 'off'}`}>{{ paid: 'Payé', pending: 'En attente', failed: 'Échoué' }[p.status]}</span></td></tr>
          ))}</tbody>
        </table>
      ) : <Empty>Aucun paiement.</Empty>)}
      {tab === 'profil' && <Profile meta={meta} user={user} setUser={setUser} />}
    </div>
  );
}

function Profile({ meta, user, setUser }) {
  const [f, setF] = useState({ name: user.name, email: user.email || '', role: user.role });
  const [saved, setSaved] = useState(false);
  return (
    <form className="panel form narrow-form" onSubmit={async (e) => { e.preventDefault(); const r = await api('/auth/me', { method: 'PATCH', body: f }); setUser(r.user); setSaved(true); }}>
      <p className="muted small">Ces informations ne sont visibles que par les personnes ayant débloqué votre contact. Membre depuis le {date(user.created_at)}.</p>
      <label className="field"><span>Nom</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="field"><span>Téléphone</span><input value={user.phone} disabled /></label>
      <label className="field"><span>Email</span><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label className="field"><span>Profil</span><select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{Object.entries(meta.user_roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <button className="btn btn-primary">{saved ? 'Enregistré ✓' : 'Enregistrer'}</button>
    </form>
  );
}
