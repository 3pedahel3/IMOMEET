import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, qs } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Empty, ErrorBox, Field, Loading, useMeta } from '../components.jsx';
import { fcfa } from '../format.js';
import { ContactActions } from './Market.jsx';

export function ServiceForm({ meta, onDone }) {
  const [f, setF] = useState({ kind: 'artisan', trade: 'plombier', title: '', price_from: '', hours_from: '08:00', hours_to: '17:00', experience_years: '', description: '' });
  const [communes, setCommunes] = useState([]);
  const [days, setDays] = useState(['lun', 'mar', 'mer', 'jeu', 'ven']);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (list, setList, v) => setList(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/services', { method: 'POST', body: { ...f, communes, days } });
      onDone();
    } catch (err) {
      setError(err);
    }
  };
  return (
    <form className="panel form" onSubmit={submit}>
      <h3>Proposer mes services</h3>
      <ErrorBox error={error} />
      <div className="row3">
        <Field label="Je suis"><select value={f.kind} onChange={set('kind')}><option value="artisan">Artisan</option><option value="prestataire">Prestataire (entreprise)</option></select></Field>
        <Field label="Métier"><select value={f.trade} onChange={set('trade')}>{Object.entries(meta.service_trades).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Tarif à partir de (FCFA)"><input type="number" min="0" value={f.price_from} onChange={set('price_from')} /></Field>
      </div>
      <Field label="Titre"><input required value={f.title} onChange={set('title')} placeholder="Ex. Plombier : fuites, sanitaires, chauffe-eau" /></Field>
      <Field label="Communes d'intervention">
        <div className="feature-checks cols">{Object.keys(meta.zones).map((c) => <label key={c} className="check"><input type="checkbox" checked={communes.includes(c)} onChange={() => toggle(communes, setCommunes, c)} /> {c}</label>)}</div>
      </Field>
      <Field label="Jours de disponibilité">
        <div className="day-picker">{Object.entries(meta.week_days).map(([k, v]) => <button type="button" key={k} className={days.includes(k) ? 'active' : ''} onClick={() => toggle(days, setDays, k)}>{v.slice(0, 3)}</button>)}</div>
      </Field>
      <div className="row3">
        <Field label="De"><input type="time" value={f.hours_from} onChange={set('hours_from')} /></Field>
        <Field label="À"><input type="time" value={f.hours_to} onChange={set('hours_to')} /></Field>
        <Field label="Années d'expérience"><input type="number" min="0" value={f.experience_years} onChange={set('experience_years')} /></Field>
      </div>
      <Field label="Description"><textarea rows={3} value={f.description} onChange={set('description')} /></Field>
      <button className="btn btn-accent">Publier</button>
    </form>
  );
}

export default function Services() {
  const meta = useMeta();
  const { user } = useAuth();
  const nav = useNavigate();
  const [filters, setFilters] = useState({ trade: '', commune: '', kind: '', available: '', day: '' });
  const [items, setItems] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const load = () => api(`/services${qs(filters)}`).then(setItems).catch(() => setItems([]));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);
  if (!meta) return <Loading />;
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.type === 'checkbox' ? (e.target.checked ? '1' : '') : e.target.value });

  return (
    <div className="container section">
      <div className="section-head">
        <div>
          <h1>Artisans & prestataires</h1>
          <p className="muted">Préparez votre nouveau logement : plomberie, électricité, peinture, nettoyage, déménagement.</p>
        </div>
        <button className="btn btn-accent" onClick={() => (user ? setShowForm(!showForm) : nav('/connexion?next=/artisans'))}>{showForm ? 'Fermer' : '+ Proposer mes services'}</button>
      </div>
      {showForm && <ServiceForm meta={meta} onDone={() => { setShowForm(false); load(); }} />}
      <div className="toolbar">
        <select value={filters.trade} onChange={set('trade')}>
          <option value="">Tous les métiers</option>
          {Object.entries(meta.service_trades).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={filters.commune} onChange={set('commune')}>
          <option value="">Toutes communes</option>
          {Object.keys(meta.zones).map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={filters.day} onChange={set('day')}>
          <option value="">N'importe quel jour</option>
          {Object.entries(meta.week_days).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={!!filters.available} onChange={set('available')} /> Disponible maintenant</label>
      </div>
      {!items ? <Loading /> : items.length === 0 ? <Empty>Aucun artisan pour ces critères.</Empty> : (
        <div className="grid">
          {items.map((s) => (
            <div key={s.id} className="card">
              <div className="card-body">
                <div className="row-between">
                  <span className="badge badge-blue static">{meta.service_trades[s.trade]}</span>
                  <span className={s.available_now ? 'status on' : 'status off'}>{s.available_now ? 'Disponible' : s.unavailable_until ? `Indisponible jusqu'au ${s.unavailable_until}` : 'Indisponible'}</span>
                </div>
                <h3>{s.title}</h3>
                <div className="muted small">{s.provider.pseudo}{s.experience_years ? ` · ${s.experience_years} ans d'expérience` : ''}</div>
                <div className="small">{s.days.map((d) => meta.week_days[d]?.slice(0, 3)).join(', ')}{s.hours_from ? ` · ${s.hours_from}–${s.hours_to}` : ''}{s.works_today ? ' · travaille aujourd\'hui' : ''}</div>
                <div className="chips">{s.communes.map((c) => <span key={c}>{c}</span>)}</div>
                {s.price_from && <div className="price small">à partir de {fcfa(s.price_from)}</div>}
                <ContactActions type="service" item={s} title={s.title} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
