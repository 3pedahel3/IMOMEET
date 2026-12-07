import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, qs } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Empty, ErrorBox, Field, Loading, PayButton, Placeholder, ReportButton, useMeta } from '../components.jsx';
import { fcfa } from '../format.js';

/** Contact d'un vendeur / prestataire : discussion anonyme puis déblocage payant. */
export function ContactActions({ type, item, title }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const [contact, setContact] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (item.contact_unlocked && !item.is_owner && user) api(`/${type === 'product' ? 'products' : 'services'}/${item.id}/contact`).then(setContact).catch(() => {});
  }, [item, type, user]);
  if (item.is_owner) return <span className="muted small">Votre publication</span>;
  const chat = async () => {
    if (!user) return nav(`/connexion?next=${window.location.pathname}`);
    try {
      const d = await api('/conversations', { method: 'POST', body: { context_type: type, context_id: item.id, message: `Bonjour, je suis intéressé(e) par « ${title} ».` } });
      nav(`/messages/${d.conversation.id}`);
    } catch (e) {
      setError(e);
    }
  };
  return (
    <div className="actions">
      <button className="btn btn-primary btn-sm" onClick={chat}>Discuter</button>
      {contact ? <a className="btn btn-ghost btn-sm" href={`tel:${contact.phone}`}>{contact.phone}</a> : !item.contact_unlocked && (
        <PayButton className="btn btn-ghost btn-sm" body={{ purpose: 'contact_unlock', context_type: type, context_id: item.id }}>
          Contact ({fcfa(item.contact_fee)})
        </PayButton>
      )}
      <ReportButton type={type} id={item.id} />
      <ErrorBox error={error} />
    </div>
  );
}

function ProductForm({ meta, onDone }) {
  const [f, setF] = useState({ title: '', category: 'ciment', price: '', unit: 'unité', stock: '', commune: '', condition: 'neuf', delivery: false, description: '' });
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    const form = new FormData();
    Object.entries(f).forEach(([k, v]) => v !== '' && form.append(k, v === true ? '1' : v === false ? '0' : v));
    if (photo) form.append('photo', photo);
    try {
      await api('/products', { method: 'POST', form });
      onDone();
    } catch (err) {
      setError(err);
    }
  };
  return (
    <form className="panel form" onSubmit={submit}>
      <h3>Vendre un article de construction</h3>
      <ErrorBox error={error} />
      <Field label="Article"><input required value={f.title} onChange={set('title')} placeholder="Ex. Ciment CPJ 42.5 (sac 50 kg)" /></Field>
      <div className="row3">
        <Field label="Catégorie"><select value={f.category} onChange={set('category')}>{Object.entries(meta.product_categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Prix (FCFA)"><input required type="number" min="0" value={f.price} onChange={set('price')} /></Field>
        <Field label="Unité"><input value={f.unit} onChange={set('unit')} placeholder="sac, m², barre…" /></Field>
      </div>
      <div className="row3">
        <Field label="Commune"><select required value={f.commune} onChange={set('commune')}><option value="">Choisir…</option>{Object.keys(meta.zones).map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="État"><select value={f.condition} onChange={set('condition')}><option value="neuf">Neuf</option><option value="occasion">Occasion</option></select></Field>
        <Field label="Stock"><input type="number" min="0" value={f.stock} onChange={set('stock')} /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={f.delivery} onChange={set('delivery')} /> Livraison possible</label>
      <Field label="Description"><textarea rows={3} value={f.description} onChange={set('description')} /></Field>
      <Field label="Photo"><input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files[0])} /></Field>
      <button className="btn btn-accent">Publier l'article</button>
    </form>
  );
}

export default function Market() {
  const meta = useMeta();
  const { user } = useAuth();
  const nav = useNavigate();
  const [filters, setFilters] = useState({ q: '', category: '', commune: '' });
  const [items, setItems] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const load = () => api(`/products${qs(filters)}`).then(setItems).catch(() => setItems([]));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);
  if (!meta) return <Loading />;

  return (
    <div className="container section">
      <div className="section-head">
        <div>
          <h1>Matériaux de construction</h1>
          <p className="muted">Ciment, fer, carreaux, sanitaire… achetez près de chez vous pour construire ou rénover.</p>
        </div>
        <button className="btn btn-accent" onClick={() => (user ? setShowForm(!showForm) : nav('/connexion?next=/materiaux'))}>{showForm ? 'Fermer' : '+ Vendre un article'}</button>
      </div>
      {showForm && <ProductForm meta={meta} onDone={() => { setShowForm(false); load(); }} />}
      <div className="toolbar">
        <input placeholder="Rechercher un article" onKeyDown={(e) => e.key === 'Enter' && setFilters({ ...filters, q: e.target.value })} />
        <select value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
          <option value="">Toutes catégories</option>
          {Object.entries(meta.product_categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={filters.commune} onChange={(e) => setFilters({ ...filters, commune: e.target.value })}>
          <option value="">Toutes communes</option>
          {Object.keys(meta.zones).map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {!items ? <Loading /> : items.length === 0 ? <Empty>Aucun article pour ces critères.</Empty> : (
        <div className="grid">
          {items.map((p) => (
            <div key={p.id} className="card">
              <div className="card-media small">{p.photo_url ? <img src={p.photo_url} alt="" /> : <Placeholder label={meta.product_categories[p.category]} />}</div>
              <div className="card-body">
                <div className="price">{fcfa(p.price)}<small> / {p.unit}</small></div>
                <h3>{p.title}</h3>
                <div className="muted small">{meta.product_categories[p.category]} · {p.commune} · {p.condition === 'neuf' ? 'Neuf' : 'Occasion'}{p.delivery ? ' · Livraison' : ''}</div>
                <div className="muted small">Vendeur : {p.seller.pseudo}</div>
                <ContactActions type="product" item={p} title={p.title} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
