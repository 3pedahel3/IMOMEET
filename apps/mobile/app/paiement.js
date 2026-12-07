import { useEffect } from 'react';
import { router } from 'expo-router';
import { Loading } from '../src/ui';

// Point de retour après paiement (imomeet://paiement) : on revient à l'écran précédent.
export default function PaymentReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return <Loading />;
}
