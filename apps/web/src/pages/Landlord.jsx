import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import { ErrorBox, Loading } from '../components.jsx';
import { fcfa } from '../format.js';

/** Page publique reçue par le propriétaire pour approuver (ou non) la reprise de son logement. */
export default function Landlord() {
  const { token } = useParams();
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [comment, setComment] = useState('');
  const load = () => api(`/landlord/${token}`).then(setD).catch(setError);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const decide = async (approve) => {
    try {
      await api(`/landlord/${token}/decision`, { method: 'POST', body: { approve, comment } });
      load();
    } catch (e) {
      setError(e);
    }
  };

  if (error) return <div className="container section narrow"><ErrorBox error={error} /></div>;
  if (!d) return <Loading />;
  return (
    <div className="container section narrow">
      <h1>Accord du propriétaire</h1>
      <div className="panel">
        <p>Bonjour{d.listing.landlord_name ? ` ${d.listing.landlord_name}` : ''},</p>
        <p>
          Votre locataire <b>{d.outgoing_tenant.name}</b> quitte le logement « {d.listing.title} » ({d.listing.quartier}, {d.listing.commune})
          et propose que <b>{d.new_tenant.name}</b> ({d.new_tenant.phone}) le reprenne aux mêmes conditions.
        </p>
        <ul>
          <li>Loyer : {fcfa(d.listing.price)} / mois</li>
          <li>Caution en place : {fcfa(d.deposit_amount)} (remboursée au sortant par le nouveau locataire via IMOMEET)</li>
          <li>Contact du locataire sortant : {d.outgoing_tenant.phone}</li>
        </ul>
        <p className="muted small">Votre caution reste inchangée : le nouveau locataire la rembourse directement à l'ancien. Vous pouvez établir un nouveau bail avec lui.</p>
        {d.can_decide ? (
          <>
            <textarea rows={3} placeholder="Commentaire (optionnel) : conditions, rendez-vous pour l'état des lieux…" value={comment} onChange={(e) => setComment(e.target.value)} />
            <div className="actions">
              <button className="btn btn-primary" onClick={() => decide(true)}>J'approuve la reprise</button>
              <button className="btn btn-ghost" onClick={() => decide(false)}>Je refuse</button>
            </div>
          </>
        ) : (
          <div className="alert info">Décision enregistrée : <b>{d.status_label}</b></div>
        )}
      </div>
    </div>
  );
}
