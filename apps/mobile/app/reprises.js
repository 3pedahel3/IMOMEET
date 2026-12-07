import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Share, Text, View } from 'react-native';
import { router } from 'expo-router';
import { api, payAndWait } from '../src/api';
import { Button, C, Empty, ErrorText, Loading, fcfa, s } from '../src/ui';

const STEPS = ['demandee', 'acceptee', 'approuvee', 'caution_sequestree', 'finalisee'];
const LABELS = ['Demande', 'Sortant', 'Propriétaire', 'Caution', 'Clés'];

function Takeover({ t, reload }) {
  const [error, setError] = useState(null);
  const act = (action) => async () => {
    setError(null);
    try {
      if (action === 'pay') {
        const p = await payAndWait(`/takeovers/${t.id}/pay`);
        if (p.status === 'paid') Alert.alert('Caution versée', 'Elle est sécurisée par IMOMEET jusqu\'à la remise des clés.');
      } else {
        await api(`/takeovers/${t.id}/${action}`, { method: 'POST' });
      }
      reload();
    } catch (e) {
      setError(e);
    }
  };
  const idx = STEPS.indexOf(t.status);
  return (
    <View style={s.panel}>
      <Text style={{ fontWeight: '700' }} onPress={() => router.push(`/annonce/${t.listing.id}`)}>{t.listing.title}</Text>
      <Text style={s.muted}>{t.role === 'sortant' ? `Repreneur : ${t.applicant.pseudo}` : `Sortant : ${t.outgoing.pseudo}`} · caution {fcfa(t.deposit_amount)}</Text>
      {idx >= 0 && (
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {LABELS.map((l, i) => (
            <View key={l} style={{ flex: 1, borderTopWidth: 4, borderColor: i <= idx ? C.primary : C.border, paddingTop: 4 }}>
              <Text style={{ fontSize: 10, color: i <= idx ? C.primary : C.muted, textAlign: 'center' }}>{l}</Text>
            </View>
          ))}
        </View>
      )}
      <Text style={{ fontWeight: '600' }}>{t.status_label}</Text>
      {t.landlord_comment ? <Text style={s.muted}>Propriétaire : « {t.landlord_comment} »</Text> : null}

      {t.role === 'sortant' && t.status === 'demandee' && (
        <View style={s.row}>
          <Button small title="Accepter" onPress={act('accept')} />
          <Button small variant="ghost" title="Refuser" onPress={act('refuse')} />
        </View>
      )}
      {t.role === 'sortant' && t.landlord_link && (
        <Button small variant="accent" title="Envoyer le lien d'accord au propriétaire" onPress={() => Share.share({
          message: `Bonjour, je quitte le logement « ${t.listing.title} ». Merci de valider la reprise par mon successeur sur IMOMEET : ${t.landlord_link}`,
        })} />
      )}
      {t.role === 'entrant' && t.status === 'approuvee' && <Button small variant="accent" title={`Verser la caution (${fcfa(t.deposit_amount)})`} onPress={act('pay')} />}
      {t.role === 'entrant' && ['demandee', 'acceptee', 'approuvee'].includes(t.status) && <Button small variant="ghost" title="Annuler ma demande" onPress={act('cancel')} />}
      {t.role === 'entrant' && t.status === 'caution_sequestree' && <Button small title="J'ai reçu les clés" onPress={act('confirm-keys')} />}
      {t.role === 'sortant' && ['caution_sequestree', 'finalisee'].includes(t.status) && <Text style={s.muted}>Montant reversé à la remise des clés : {fcfa(t.payout_amount)}</Text>}
      <ErrorText error={error} />
    </View>
  );
}

export default function Takeovers() {
  const [list, setList] = useState(null);
  const load = useCallback(() => api('/takeovers').then(setList).catch(() => setList([])), []);
  useEffect(() => {
    load();
  }, [load]);
  if (!list) return <Loading />;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      {list.length === 0 ? <Empty>Aucune reprise en cours. Les annonces « Reprise » permettent de reprendre un logement et sa caution.</Empty> : list.map((t) => <Takeover key={t.id} t={t} reload={load} />)}
    </ScrollView>
  );
}
