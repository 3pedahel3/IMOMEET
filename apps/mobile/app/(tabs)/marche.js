import { useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { api, payAndWait, qs } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Button, Chips, Empty, Loading, fcfa, s, useMeta } from '../../src/ui';

function ContactActions({ type, item, reload }) {
  const { user } = useAuth();
  const [contact, setContact] = useState(null);
  useEffect(() => {
    if (user && item.contact_unlocked && !item.is_owner) api(`/${type === 'product' ? 'products' : 'services'}/${item.id}/contact`).then(setContact).catch(() => {});
  }, [item, user, type]);
  if (item.is_owner) return <Text style={s.muted}>Votre publication</Text>;
  const needLogin = () => router.push('/connexion');
  return (
    <View style={s.row}>
      <Button small title="Discuter" onPress={async () => {
        if (!user) return needLogin();
        const d = await api('/conversations', { method: 'POST', body: { context_type: type, context_id: item.id, message: `Bonjour, je suis intéressé(e) par « ${item.title} ».` } });
        router.push(`/conversation/${d.conversation.id}`);
      }} />
      {contact ? (
        <Button small variant="ghost" title={contact.phone} onPress={() => Linking.openURL(`tel:${contact.phone}`)} />
      ) : (
        <Button small variant="ghost" title={`Contact (${fcfa(item.contact_fee)})`} onPress={async () => {
          if (!user) return needLogin();
          try {
            const p = await payAndWait('/payments', { purpose: 'contact_unlock', context_type: type, context_id: item.id });
            if (p.status === 'paid') reload();
          } catch (e) {
            Alert.alert('Erreur', e.message);
          }
        }} />
      )}
    </View>
  );
}

export default function Market() {
  const meta = useMeta();
  const [tab, setTab] = useState('services');
  const [filters, setFilters] = useState({ trade: '', category: '', commune: '', available: '' });
  const [items, setItems] = useState(null);

  const load = () => {
    setItems(null);
    const path = tab === 'services'
      ? `/services${qs({ trade: filters.trade, commune: filters.commune, available: filters.available })}`
      : `/products${qs({ category: filters.category, commune: filters.commune })}`;
    api(path).then(setItems).catch(() => setItems([]));
  };
  useEffect(load, [tab, filters]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!meta) return <Loading />;
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Chips options={[['services', 'Artisans & prestataires'], ['products', 'Matériaux']]} value={tab} onChange={(t) => t && setTab(t)} />
      {tab === 'services' ? (
        <>
          <Chips options={[['', 'Tous métiers'], ...Object.entries(meta.service_trades)]} value={filters.trade} onChange={(trade) => set({ trade })} />
          <Chips options={[['1', 'Disponibles maintenant']]} value={filters.available} onChange={(available) => set({ available })} />
        </>
      ) : (
        <Chips options={[['', 'Toutes catégories'], ...Object.entries(meta.product_categories)]} value={filters.category} onChange={(category) => set({ category })} />
      )}
      <Chips options={[['', 'Toutes communes'], ...Object.keys(meta.zones).map((c) => [c, c])]} value={filters.commune} onChange={(commune) => set({ commune })} />
      <Text style={s.muted}>Pour publier un article ou vos disponibilités d'artisan, utilisez l'onglet Compte.</Text>

      {!items ? <Loading /> : items.length === 0 ? <Empty>Aucun résultat.</Empty> : items.map((it) => (
        <View key={it.id} style={s.panel}>
          {tab === 'services' ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: '#2563eb', fontWeight: '700' }}>{meta.service_trades[it.trade]}</Text>
                <Text style={{ color: it.available_now ? '#15803d' : '#b45309', fontWeight: '700' }}>{it.available_now ? '● Disponible' : 'Indisponible'}</Text>
              </View>
              <Text style={s.cardTitle}>{it.title}</Text>
              <Text style={s.muted}>{it.provider.pseudo} · {it.days.map((d) => meta.week_days[d]?.slice(0, 3)).join(', ')} {it.hours_from ? `· ${it.hours_from}–${it.hours_to}` : ''}</Text>
              <Text style={s.muted}>{it.communes.join(', ')}</Text>
              {it.price_from ? <Text style={s.price}>à partir de {fcfa(it.price_from)}</Text> : null}
              <ContactActions type="service" item={it} reload={load} />
            </>
          ) : (
            <>
              <Text style={s.price}>{fcfa(it.price)} <Text style={s.muted}>/ {it.unit}</Text></Text>
              <Text style={s.cardTitle}>{it.title}</Text>
              <Text style={s.muted}>{meta.product_categories[it.category]} · {it.commune} · {it.condition === 'neuf' ? 'Neuf' : 'Occasion'}{it.delivery ? ' · Livraison' : ''}</Text>
              <ContactActions type="product" item={it} reload={load} />
            </>
          )}
        </View>
      ))}
      <View style={{ height: 20 }} />
    </ScrollView>
  );
}
