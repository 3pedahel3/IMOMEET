import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox, Loading, PayButton, Placeholder, ReportButton, useMeta } from '../components.jsx';
import { date, fcfa, moveOutLabel, priceSuffix } from '../format.js';

function VirtualTour({ url }) {
  if (/youtube\.com|youtu\.be|matterport|kuula|vimeo/.test(url)) {
    const src = url.replace('watch?v=', 'embed/').replace('youtu.be/', 'youtube.com/embed/');
    return <iframe className="tour" src={src} title="Visite virtuelle" allowFullScreen />;
  }
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return <video className="tour" src={url} controls />;
  return <a className="btn btn-primary" href={url} target="_blank" rel="noreferrer">Ouvrir la visite virtuelle</a>;
}

export default function ListingDetail() {
  const { id } = useParams();
  const meta = useMeta();
  const { user } = useAuth();
  const nav = useNavigate();
  const [l, setL] = useState(null);
  const [error, setError] = useState(null);
  const [photo, setPhoto] = useState(0);
  const [contact, setContact] = useState(null);
  const [msg, setMsg] = useState('');
  const [takeoverMsg, setTakeoverMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api(`/listings/${id}`).then(setL).catch(setError);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user?.id]);
  useEffect(() => {
    if (l?.contact_unlocked && !l.is_owner) api(`/listings/${id}/contact`).then(setContact).catch(() => {});
  }, [l?.contact_unlocked, l?.is_owner, id]);

  if (error) return <div className="container section"><ErrorBox error={error} /></div>;
  if (!l) return <Loading />;

  const requireLogin = () => nav(`/connexion?next=/annonces/${id}`);

  const startChat = async (e) => {
    e.preventDefault();
    if (!user) return requireLogin();
    setBusy(true);
    try {
      const d = await api('/conversations', { method: 'POST', body: { context_type: 'listing', context_id: l.id, message: msg || undefined } });
      nav(`/messages/${d.conversation.id}`);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  const requestTakeover = async () => {
    if (!user) return requireLogin();
    setBusy(true);
    try {
      await api(`/takeovers/listing/${l.id}`, { method: 'POST', body: { message: takeoverMsg } });
      await load();
    } catch (err) {
      setError(err);
    }
    setBusy(false);
  };

  const toggleFav = async () => {
    if (!user) return requireLogin();
    await api(`/listings/${l.id}/favorite`, { method: l.is_favorite ? 'DELETE' : 'POST' });
    setL({ ...l, is_favorite: !l.is_favorite });
  };

  const setStatus = async (status) => {
    await api(`/listings/${l.id}`, { method: 'PATCH', body: { status } });
    load();
  };

  return (
    <div className="container section detail">
      <div className="detail-main">
        <div className="gallery">
          {l.photos.length ? <img src={l.photos[photo]} alt={l.title} /> : <Placeholder label="Pas encore de photo" />}
          {l.photos.length > 1 && (
            <div className="thumbs">
              {l.photos.map((p, i) => <button key={p} className={i === photo ? 'active' : ''} onClick={() => setPhoto(i)}><img src={p} alt="" /></button>)}
            </div>
          )}
        </div>

        <div className="detail-head">
          <div>
            <div className="muted">{meta?.listing_kinds[l.kind]} · {meta?.property_types[l.property_type]}</div>
            <h1>{l.title}</h1>
            <div className="muted">{l.quartier ? `${l.quartier}, ` : ''}{l.commune} · publié le {date(l.created_at)} · {l.views} vues</div>
          </div>
          <button className="btn btn-ghost" onClick={toggleFav}>{l.is_favorite ? '♥ Favori' : '♡ Favori'}</button>
        </div>

        {l.is_owner && l.status === 'suspendue' && (
          <div className="alert error">Annonce suspendue par la modération{l.moderation_note ? ` : ${l.moderation_note}` : ''}.</div>
        )}
        {l.kind === 'demenagement' && (
          <div className="alert info">
            <b>{moveOutLabel(l.move_out_date)}</b> (départ prévu le {date(l.move_out_date)}). L'occupant actuel cherche un successeur pour reprendre le logement
            {l.deposit_amount ? <> et lui rembourser sa caution de <b>{fcfa(l.deposit_amount)}</b></> : null}, avec l'accord du propriétaire.
          </div>
        )}

        <div className="specs">
          <div><span>{l.kind === 'vente' ? 'Prix' : 'Loyer'}</span><b>{fcfa(l.price)}{priceSuffix(l.kind)}</b></div>
          {l.deposit_months != null && <div><span>Caution</span><b>{l.deposit_months} mois{l.deposit_amount ? ` (${fcfa(l.deposit_amount)})` : ''}</b></div>}
          {l.advance_months != null && <div><span>Avance</span><b>{l.advance_months} mois</b></div>}
          {l.agency_fee != null && <div><span>Frais d'agence</span><b>{fcfa(l.agency_fee)}</b></div>}
          <div><span>Chambres</span><b>{l.bedrooms}</b></div>
          <div><span>Salles d'eau</span><b>{l.bathrooms}</b></div>
          {l.surface && <div><span>Surface</span><b>{l.surface} m²</b></div>}
          <div><span>Meublé</span><b>{l.furnished ? 'Oui' : 'Non'}</b></div>
          {l.available_from && <div><span>Disponible le</span><b>{date(l.available_from)}</b></div>}
        </div>

        {l.features.length > 0 && (
          <>
            <h3>Équipements</h3>
            <div className="chips big">{l.features.map((f) => <span key={f}>{meta?.features[f] || f}</span>)}</div>
          </>
        )}

        <h3>Description</h3>
        <p className="pre">{l.description || 'Pas de description.'}</p>

        {l.has_virtual_tour && (
          <div className="panel">
            <h3>Visite virtuelle</h3>
            {l.virtual_tour_unlocked ? <VirtualTour url={l.virtual_tour_url} /> : (
              <>
                <p className="muted">Visitez ce logement à distance avant de vous déplacer : idéal si vous travaillez en journée.</p>
                <PayButton body={{ purpose: 'virtual_tour', context_type: 'listing', context_id: l.id }}>
                  Accéder à la visite virtuelle ({fcfa(l.virtual_tour_price)})
                </PayButton>
              </>
            )}
          </div>
        )}
      </div>

      <aside className="detail-side">
        <div className="panel sticky">
          <div className="owner">
            <div className="avatar">{l.owner.pseudo.split('-').pop().slice(0, 2)}</div>
            <div>
              <b>{l.owner.pseudo}</b>
              <div className="muted">{meta?.user_roles[l.owner.role]}</div>
            </div>
          </div>

          {l.is_owner ? (
            <>
              <p className="muted">C'est votre annonce.</p>
              {l.landlord_name && <p className="muted">Propriétaire déclaré : {l.landlord_name} {l.landlord_phone}</p>}
              <label>Statut</label>
              <select value={l.status} onChange={(e) => setStatus(e.target.value)}>
                <option value="active">Active</option>
                <option value="reservee">Réservée</option>
                <option value="louee">Louée / vendue</option>
                <option value="archivee">Archivée</option>
              </select>
              <Link to="/mon-espace" className="btn btn-ghost">Gérer mes demandes</Link>
            </>
          ) : (
            <>
              <form onSubmit={startChat}>
                <textarea rows={3} placeholder="Écrivez à l'annonceur (vos coordonnées restent privées)" value={msg} onChange={(e) => setMsg(e.target.value)} />
                <button className="btn btn-primary" disabled={busy}>Discuter anonymement</button>
              </form>

              <div className="divider" />
              {l.contact_unlocked ? (
                <div className="contact">
                  <div className="muted">Contact débloqué</div>
                  {contact ? <><b>{contact.name}</b><a href={`tel:${contact.phone}`} className="phone">{contact.phone}</a></> : <Loading />}
                </div>
              ) : (
                <>
                  <p className="muted small">Prêt à visiter ? Débloquez le numéro de l'annonceur pour fixer le rendez-vous.</p>
                  <PayButton body={{ purpose: 'contact_unlock', context_type: 'listing', context_id: l.id }}>
                    Débloquer le contact ({fcfa(l.contact_fee)})
                  </PayButton>
                </>
              )}

              {l.kind === 'demenagement' && l.status === 'active' && (
                <>
                  <div className="divider" />
                  <h4>Reprendre ce logement</h4>
                  {l.my_takeover ? (
                    <p>Votre demande : <b>{meta?.takeover_statuses[l.my_takeover.status]}</b>. <Link to="/mon-espace#reprises">Suivre</Link></p>
                  ) : (
                    <>
                      <p className="muted small">
                        Vous reprenez le bail et remboursez la caution ({fcfa(l.deposit_amount)}) au locataire sortant.
                        Le propriétaire valide votre dossier, puis la caution est versée sur IMOMEET et reversée seulement à la remise des clés.
                      </p>
                      <textarea rows={2} placeholder="Présentez-vous (profession, date d'entrée souhaitée…)" value={takeoverMsg} onChange={(e) => setTakeoverMsg(e.target.value)} />
                      <button className="btn btn-accent" disabled={busy} onClick={requestTakeover}>Demander la reprise</button>
                    </>
                  )}
                </>
              )}
            </>
          )}
          <ErrorBox error={error} />
          {!l.is_owner && <ReportButton type="listing" id={l.id} label="Signaler cette annonce" />}
        </div>
      </aside>
    </div>
  );
}
