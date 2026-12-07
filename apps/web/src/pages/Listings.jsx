import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, qs } from '../api.js';
import { ListingCard, Loading, ErrorBox, Empty, useMeta } from '../components.jsx';

const KEYS = ['q', 'kind', 'property_type', 'commune', 'quartier', 'min_price', 'max_price', 'bedrooms', 'furnished', 'features', 'virtual_tour', 'sort', 'page'];

export default function Listings() {
  const meta = useMeta();
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(KEYS.map((k) => [k, params.get(k) || '']));
  const features = filters.features ? filters.features.split(',') : [];
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    setData(null);
    api(`/listings${qs({ ...filters, limit: 12 })}`).then(setData).catch(setError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString()]);

  const set = (patch) => {
    const next = { ...filters, page: '', ...patch };
    if (patch.commune !== undefined) next.quartier = '';
    setParams(qs(next));
  };
  const toggleFeature = (f) => set({ features: (features.includes(f) ? features.filter((x) => x !== f) : [...features, f]).join(',') });

  return (
    <div className="container section listings-layout">
      <aside key={params.toString()} className={showFilters ? 'filters open' : 'filters'}>
        <h3>Filtrer</h3>
        <input placeholder="Mot-clé (ex. Angré, piscine…)" defaultValue={filters.q} onKeyDown={(e) => e.key === 'Enter' && set({ q: e.target.value })} onBlur={(e) => e.target.value !== filters.q && set({ q: e.target.value })} />
        <label>Offre</label>
        <select value={filters.kind} onChange={(e) => set({ kind: e.target.value })}>
          <option value="">Toutes</option>
          {meta && Object.entries(meta.listing_kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label>Type de bien</label>
        <select value={filters.property_type} onChange={(e) => set({ property_type: e.target.value })}>
          <option value="">Tous</option>
          {meta && Object.entries(meta.property_types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label>Commune</label>
        <select value={filters.commune} onChange={(e) => set({ commune: e.target.value })}>
          <option value="">Toutes</option>
          {meta && Object.keys(meta.zones).map((c) => <option key={c}>{c}</option>)}
        </select>
        {filters.commune && meta && (
          <>
            <label>Quartier</label>
            <select value={filters.quartier} onChange={(e) => set({ quartier: e.target.value })}>
              <option value="">Tous</option>
              {meta.zones[filters.commune]?.map((q) => <option key={q}>{q}</option>)}
            </select>
          </>
        )}
        <label>Prix (FCFA)</label>
        <div className="row2">
          <input type="number" placeholder="Min" defaultValue={filters.min_price} onBlur={(e) => set({ min_price: e.target.value })} />
          <input type="number" placeholder="Max" defaultValue={filters.max_price} onBlur={(e) => set({ max_price: e.target.value })} />
        </div>
        <label>Chambres minimum</label>
        <select value={filters.bedrooms} onChange={(e) => set({ bedrooms: e.target.value })}>
          <option value="">Peu importe</option>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={filters.furnished === '1'} onChange={(e) => set({ furnished: e.target.checked ? '1' : '' })} /> Meublé</label>
        <label className="check"><input type="checkbox" checked={filters.virtual_tour === '1'} onChange={(e) => set({ virtual_tour: e.target.checked ? '1' : '' })} /> Avec visite virtuelle</label>
        <label>Équipements</label>
        <div className="feature-checks">
          {meta && Object.entries(meta.features).map(([k, v]) => (
            <label key={k} className="check"><input type="checkbox" checked={features.includes(k)} onChange={() => toggleFeature(k)} /> {v}</label>
          ))}
        </div>
        <button className="btn btn-ghost" onClick={() => setParams('')}>Réinitialiser</button>
      </aside>

      <div>
        <div className="section-head">
          <h2>{filters.kind && meta ? meta.listing_kinds[filters.kind] : 'Toutes les offres'}{filters.commune ? ` à ${filters.commune}` : ''}</h2>
          <div className="row-gap">
            <button className="btn btn-ghost btn-sm only-mobile" onClick={() => setShowFilters(!showFilters)}>Filtres</button>
            <select value={filters.sort} onChange={(e) => set({ sort: e.target.value })}>
              <option value="">Plus récentes</option>
              <option value="prix_asc">Prix croissant</option>
              <option value="prix_desc">Prix décroissant</option>
              <option value="demenagement_proche">Libération la plus proche</option>
            </select>
          </div>
        </div>
        <ErrorBox error={error} />
        {!data ? <Loading /> : (
          <>
            <p className="muted">{data.total} résultat{data.total > 1 ? 's' : ''}</p>
            {data.items.length ? <div className="grid">{data.items.map((l) => <ListingCard key={l.id} l={l} meta={meta} />)}</div> : <Empty>Aucune offre ne correspond. Élargissez vos critères.</Empty>}
            {data.pages > 1 && (
              <div className="pager">
                {Array.from({ length: data.pages }, (_, i) => i + 1).map((p) => (
                  <button key={p} className={p === data.page ? 'active' : ''} onClick={() => set({ page: String(p) })}>{p}</button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
