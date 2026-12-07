import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { ErrorBox } from '../components.jsx';
import { fcfa } from '../format.js';

export default function PaymentReturn() {
  const [params] = useSearchParams();
  const pid = params.get('pid');
  const next = params.get('next');
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let tries = 0;
    let timer;
    const check = async () => {
      try {
        const r = await api(`/payments/${pid}`);
        setP(r);
        if (r.status === 'pending' && tries++ < 20) timer = setTimeout(check, 3000);
      } catch (e) {
        setError(e);
      }
    };
    check();
    return () => clearTimeout(timer);
  }, [pid]);

  const back = next?.startsWith('/') ? next : p?.context_type === 'listing' ? `/annonces/${p.context_id}` : p?.context_type === 'takeover' ? '/mon-espace#reprises' : '/';

  return (
    <div className="container section narrow center">
      <ErrorBox error={error} />
      {!p ? <p>Vérification du paiement…</p> : p.status === 'paid' ? (
        <>
          <div className="big-icon ok">✓</div>
          <h1>Paiement confirmé</h1>
          <p>{fcfa(p.amount)} payés{p.method ? ` par ${p.method}` : ''}.</p>
          <Link className="btn btn-primary" to={back}>Continuer</Link>
        </>
      ) : p.status === 'failed' ? (
        <>
          <div className="big-icon ko">✕</div>
          <h1>Paiement non abouti</h1>
          <p>Aucun montant n'a été débité. Vous pouvez réessayer.</p>
          <Link className="btn btn-ghost" to={back}>Retour</Link>
        </>
      ) : (
        <>
          <h1>Paiement en attente</h1>
          <p>Validez la transaction sur votre téléphone (code mobile money). Cette page se met à jour automatiquement.</p>
        </>
      )}
    </div>
  );
}
