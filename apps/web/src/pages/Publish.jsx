import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { ErrorBox, Field, Loading, useMeta } from '../components.jsx';

const INITIAL = {
  kind: 'demenagement', title: '', property_type: 'appartement', commune: '', quartier: '', price: '', deposit_months: '2', advance_months: '2',
  agency_fee: '', bedrooms: '1', bathrooms: '1', surface: '', furnished: false, move_out_date: '', available_from: '', landlord_name: '', landlord_phone: '',
  virtual_tour_url: '', virtual_tour_price: '', description: '',
};

export default function Publish() {
  const meta = useMeta();
  const nav = useNavigate();
  const [f, setF] = useState(INITIAL);
  const [features, setFeatures] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [tourFile, setTourFile] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!meta) return <Loading />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const isMove = f.kind === 'demenagement';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData();
    Object.entries(f).forEach(([k, v]) => {
      if (v !== '' && v !== false) form.append(k, v === true ? '1' : v);
    });
    form.append('features', JSON.stringify(features));
    photos.forEach((p) => form.append('photos', p));
    if (tourFile) form.append('virtual_tour_file', tourFile);
    try {
      const l = await api('/listings', { method: 'POST', form });
      nav(`/annonces/${l.id}`);
    } catch (err) {
      setError(err);
      setBusy(false);
      window.scrollTo(0, 0);
    }
  };

  return (
    <div className="container section narrow">
      <h1>Publier une annonce</h1>
      <p className="muted">Vos coordonnées ne sont jamais affichées : les intéressés vous écrivent via la messagerie IMOMEET.</p>
      <ErrorBox error={error} />
      <form onSubmit={submit} className="form">
        <div className="kind-picker">
          {Object.entries(meta.listing_kinds).map(([k, v]) => (
            <button type="button" key={k} className={f.kind === k ? 'active' : ''} onClick={() => setF({ ...f, kind: k })}>{v}</button>
          ))}
        </div>

        {isMove && (
          <div className="alert info">
            Vous déménagez ? Publiez votre logement actuel : un nouveau locataire le reprend et vous rembourse votre caution,
            après accord de votre propriétaire (il recevra un lien pour valider).
          </div>
        )}

        <Field label="Titre de l'annonce">
          <input required value={f.title} onChange={set('title')} placeholder={isMove ? 'Ex. Je quitte mon 3 pièces à Angré' : 'Ex. Appartement 3 pièces neuf à Marcory'} />
        </Field>
        <div className="row3">
          <Field label="Type de bien">
            <select value={f.property_type} onChange={set('property_type')}>
              {Object.entries(meta.property_types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Commune">
            <select required value={f.commune} onChange={(e) => setF({ ...f, commune: e.target.value, quartier: '' })}>
              <option value="">Choisir…</option>
              {Object.keys(meta.zones).map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Quartier">
            <input list="quartiers" value={f.quartier} onChange={set('quartier')} placeholder="Ex. Riviera 3" />
            <datalist id="quartiers">{(meta.zones[f.commune] || []).map((q) => <option key={q} value={q} />)}</datalist>
          </Field>
        </div>

        <div className="row3">
          <Field label={f.kind === 'vente' ? 'Prix de vente (FCFA)' : 'Loyer mensuel (FCFA)'}>
            <input required type="number" min="0" value={f.price} onChange={set('price')} />
          </Field>
          {f.kind !== 'vente' && (
            <>
              <Field label="Caution (mois)" hint={f.price && f.deposit_months ? `Soit ${(f.price * f.deposit_months).toLocaleString('fr-FR')} FCFA` : ''}>
                <input type="number" min="0" value={f.deposit_months} onChange={set('deposit_months')} />
              </Field>
              <Field label="Avance (mois)">
                <input type="number" min="0" value={f.advance_months} onChange={set('advance_months')} />
              </Field>
            </>
          )}
        </div>

        <div className="row3">
          <Field label="Chambres"><input type="number" min="0" value={f.bedrooms} onChange={set('bedrooms')} /></Field>
          <Field label="Salles d'eau"><input type="number" min="0" value={f.bathrooms} onChange={set('bathrooms')} /></Field>
          <Field label="Surface (m²)"><input type="number" min="0" value={f.surface} onChange={set('surface')} /></Field>
        </div>

        <div className="row3">
          {isMove ? (
            <Field label="Date prévue du déménagement"><input required type="date" value={f.move_out_date} onChange={set('move_out_date')} /></Field>
          ) : (
            <Field label="Disponible à partir du"><input type="date" value={f.available_from} onChange={set('available_from')} /></Field>
          )}
          {!isMove && f.kind !== 'vente' && (
            <Field label="Frais d'agence / démarcheur (FCFA)"><input type="number" min="0" value={f.agency_fee} onChange={set('agency_fee')} /></Field>
          )}
          <label className="check"><input type="checkbox" checked={f.furnished} onChange={set('furnished')} /> Meublé</label>
        </div>

        {isMove && (
          <div className="row2">
            <Field label="Nom du propriétaire (privé)" hint="Jamais affiché publiquement"><input value={f.landlord_name} onChange={set('landlord_name')} /></Field>
            <Field label="Téléphone du propriétaire (privé)"><input value={f.landlord_phone} onChange={set('landlord_phone')} /></Field>
          </div>
        )}

        <Field label="Équipements">
          <div className="feature-checks cols">
            {Object.entries(meta.features).map(([k, v]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={features.includes(k)} onChange={() => setFeatures(features.includes(k) ? features.filter((x) => x !== k) : [...features, k])} /> {v}
              </label>
            ))}
          </div>
        </Field>

        <Field label="Description">
          <textarea rows={5} value={f.description} onChange={set('description')} placeholder="État du logement, accès, voisinage, conditions…" />
        </Field>

        <Field label="Photos (10 max)">
          <input type="file" accept="image/*" multiple onChange={(e) => setPhotos([...e.target.files].slice(0, 10))} />
        </Field>

        <fieldset className="panel">
          <legend>Visite virtuelle payante (optionnel)</legend>
          <p className="muted small">Ajoutez une vidéo de visite ou un lien (YouTube, Matterport, Kuula…). Les visiteurs paient pour y accéder.</p>
          <div className="row3">
            <Field label="Lien de la visite"><input value={f.virtual_tour_url} onChange={set('virtual_tour_url')} placeholder="https://…" /></Field>
            <Field label="ou fichier vidéo"><input type="file" accept="video/*" onChange={(e) => setTourFile(e.target.files[0] || null)} /></Field>
            <Field label="Prix d'accès (FCFA)" hint={`Par défaut : ${meta.fees.virtual_tour_default} FCFA`}><input type="number" min="0" value={f.virtual_tour_price} onChange={set('virtual_tour_price')} /></Field>
          </div>
        </fieldset>

        <button className="btn btn-accent btn-lg" disabled={busy}>{busy ? 'Publication…' : 'Publier l\'annonce'}</button>
      </form>
    </div>
  );
}
