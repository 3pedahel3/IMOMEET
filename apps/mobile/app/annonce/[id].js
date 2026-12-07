import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Linking, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { api, payAndWait } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Button, C, ErrorText, Input, Loading, ReportLink, fcfa, moveOutLabel, s, useMeta } from '../../src/ui';

export default function ListingDetail() {
  const { id } = useLocalSearchParams();
  const meta = useMeta();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [l, setL] = useState(null);
  const [contact, setContact] = useState(null);
  const [msg, setMsg] = useState('');
  const [takeoverMsg, setTakeoverMsg] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api(`/listings/${id}`);
      setL(d);
      if (d.contact_unlocked && !d.is_owner) setContact(await api(`/listings/${id}/contact`));
    } catch (e) {
      setError(e);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load, user?.id]);

  const guard = (fn) => async () => {
    if (!user) return router.push('/connexion');
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  };

  const pay = (purpose) => guard(async () => {
    const p = await payAndWait('/payments', { purpose, context_type: 'listing', context_id: l.id });
    if (p.status === 'paid') Alert.alert('Paiement confirmé', `${fcfa(p.amount)} payés.`);
    else if (p.status === 'failed') Alert.alert('Paiement non abouti', 'Aucun montant débité.');
    await load();
  });

  if (!l) return error ? <View style={s.pad}><ErrorText error={error} /></View> : <Loading />;

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ paddingBottom: 40 }}>
      {l.photos.length ? (
        <ScrollView horizontal pagingEnabled>
          {l.photos.map((p) => <Image key={p} source={{ uri: p }} style={{ width, height: 260 }} />)}
        </ScrollView>
      ) : <View style={{ height: 180, backgroundColor: '#e6efe9', alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 50, color: '#9fb5ab' }}>⌂</Text></View>}

      <View style={s.pad}>
        <Text style={s.muted}>{meta?.listing_kinds[l.kind]} · {meta?.property_types[l.property_type]}</Text>
        <Text style={s.h1}>{l.title}</Text>
        <Text style={s.muted}>{l.quartier ? `${l.quartier}, ` : ''}{l.commune} · {l.views} vues</Text>
        <Text style={s.price}>{fcfa(l.price)}{l.kind !== 'vente' ? ' / mois' : ''}</Text>

        {l.kind === 'demenagement' && (
          <Text style={s.info}>
            {moveOutLabel(l.move_out_date)} (départ le {l.move_out_date}). L'occupant cherche un successeur qui reprend le logement
            {l.deposit_amount ? ` et lui rembourse sa caution de ${fcfa(l.deposit_amount)}` : ''}, avec l'accord du propriétaire.
          </Text>
        )}

        <View style={s.panel}>
          {[
            ['Caution', l.deposit_months != null ? `${l.deposit_months} mois` : null],
            ['Avance', l.advance_months != null ? `${l.advance_months} mois` : null],
            ["Frais d'agence", l.agency_fee != null ? fcfa(l.agency_fee) : null],
            ['Chambres', l.bedrooms],
            ["Salles d'eau", l.bathrooms],
            ['Surface', l.surface ? `${l.surface} m²` : null],
            ['Meublé', l.furnished ? 'Oui' : 'Non'],
          ].filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={s.muted}>{k}</Text><Text style={{ fontWeight: '600' }}>{v}</Text>
            </View>
          ))}
        </View>

        {l.features.length > 0 && <Text>{l.features.map((f) => meta?.features[f] || f).join(' · ')}</Text>}
        <Text style={{ lineHeight: 21 }}>{l.description}</Text>

        {l.has_virtual_tour && (
          <View style={s.panel}>
            <Text style={s.h2}>Visite virtuelle</Text>
            {l.virtual_tour_unlocked ? (
              <Button title="Lancer la visite" onPress={() => WebBrowser.openBrowserAsync(l.virtual_tour_url)} />
            ) : (
              <>
                <Text style={s.muted}>Visitez à distance avant de vous déplacer.</Text>
                <Button variant="accent" disabled={busy} title={`Accéder à la visite (${fcfa(l.virtual_tour_price)})`} onPress={pay('virtual_tour')} />
              </>
            )}
          </View>
        )}

        <View style={s.panel}>
          <Text style={{ fontWeight: '700' }}>Annonceur : {l.owner.pseudo}</Text>
          {l.is_owner ? <Text style={s.muted}>C'est votre annonce.</Text> : (
            <>
              <Input multiline placeholder="Écrivez à l'annonceur (vos coordonnées restent privées)" value={msg} onChangeText={setMsg} />
              <Button title="Discuter anonymement" disabled={busy} onPress={guard(async () => {
                const d = await api('/conversations', { method: 'POST', body: { context_type: 'listing', context_id: l.id, message: msg || undefined } });
                router.push(`/conversation/${d.conversation.id}`);
              })} />
              {contact ? (
                <View style={{ backgroundColor: '#effaf4', padding: 12, borderRadius: 10 }}>
                  <Text style={s.muted}>Contact débloqué</Text>
                  <Text style={{ fontWeight: '700' }}>{contact.name}</Text>
                  <Text style={{ color: C.primary, fontSize: 20, fontWeight: '700' }} onPress={() => Linking.openURL(`tel:${contact.phone}`)}>{contact.phone}</Text>
                </View>
              ) : (
                <Button variant="accent" disabled={busy} title={`Débloquer le contact (${fcfa(l.contact_fee)})`} onPress={pay('contact_unlock')} />
              )}
            </>
          )}
        </View>

        {l.kind === 'demenagement' && !l.is_owner && l.status === 'active' && (
          <View style={s.panel}>
            <Text style={s.h2}>Reprendre ce logement</Text>
            {l.my_takeover ? (
              <>
                <Text>Votre demande : {meta?.takeover_statuses[l.my_takeover.status]}</Text>
                <Button variant="ghost" title="Suivre mes reprises" onPress={() => router.push('/reprises')} />
              </>
            ) : (
              <>
                <Text style={s.muted}>Vous remboursez la caution ({fcfa(l.deposit_amount)}) au locataire sortant. Le propriétaire valide, la caution est sécurisée par IMOMEET puis reversée à la remise des clés.</Text>
                <Input multiline placeholder="Présentez-vous" value={takeoverMsg} onChangeText={setTakeoverMsg} />
                <Button variant="accent" disabled={busy} title="Demander la reprise" onPress={guard(async () => {
                  await api(`/takeovers/listing/${l.id}`, { method: 'POST', body: { message: takeoverMsg } });
                  await load();
                })} />
              </>
            )}
          </View>
        )}
        <ErrorText error={error} />
        {user && !l.is_owner && <ReportLink type="listing" id={l.id} label="Signaler cette annonce" />}
      </View>
    </ScrollView>
  );
}
