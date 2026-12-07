import { useCallback, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Button, Chips, Empty, ErrorText, Input, Label, ListingCard, s, useMeta } from '../../src/ui';

function ServiceForm({ meta, onDone }) {
  const [f, setF] = useState({ kind: 'artisan', trade: 'plombier', title: '', price_from: '', hours_from: '08:00', hours_to: '17:00' });
  const [communes, setCommunes] = useState([]);
  const [days, setDays] = useState(['lun', 'mar', 'mer', 'jeu', 'ven']);
  const [error, setError] = useState(null);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <View style={s.panel}>
      <Text style={s.h2}>Proposer mes services</Text>
      <Chips options={[['artisan', 'Artisan'], ['prestataire', 'Prestataire']]} value={f.kind} onChange={(v) => v && set('kind')(v)} />
      <Chips options={Object.entries(meta.service_trades)} value={f.trade} onChange={(v) => v && set('trade')(v)} />
      <Input placeholder="Titre (ex. Plombier : fuites, sanitaires)" value={f.title} onChangeText={set('title')} />
      <Input placeholder="Tarif à partir de (FCFA)" keyboardType="numeric" value={f.price_from} onChangeText={set('price_from')} />
      <Label>Communes d'intervention</Label>
      <Chips multiple options={Object.keys(meta.zones).map((c) => [c, c])} value={communes} onChange={setCommunes} />
      <Label>Jours disponibles</Label>
      <Chips multiple options={Object.entries(meta.week_days).map(([k, v]) => [k, v.slice(0, 3)])} value={days} onChange={setDays} />
      <View style={s.row}>
        <Input style={{ flex: 1 }} value={f.hours_from} onChangeText={set('hours_from')} placeholder="08:00" />
        <Input style={{ flex: 1 }} value={f.hours_to} onChangeText={set('hours_to')} placeholder="17:00" />
      </View>
      <ErrorText error={error} />
      <Button variant="accent" title="Publier" onPress={async () => {
        try {
          await api('/services', { method: 'POST', body: { ...f, communes, days } });
          onDone();
        } catch (e) {
          setError(e);
        }
      }} />
    </View>
  );
}

function ProductForm({ meta, onDone }) {
  const [f, setF] = useState({ title: '', category: 'ciment', price: '', unit: 'unité', commune: '' });
  const [error, setError] = useState(null);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <View style={s.panel}>
      <Text style={s.h2}>Vendre un article</Text>
      <Input placeholder="Article (ex. Ciment CPJ 42.5)" value={f.title} onChangeText={set('title')} />
      <Chips options={Object.entries(meta.product_categories)} value={f.category} onChange={(v) => v && set('category')(v)} />
      <View style={s.row}>
        <Input style={{ flex: 2 }} placeholder="Prix (FCFA)" keyboardType="numeric" value={f.price} onChangeText={set('price')} />
        <Input style={{ flex: 1 }} placeholder="Unité" value={f.unit} onChangeText={set('unit')} />
      </View>
      <Chips options={Object.keys(meta.zones).map((c) => [c, c])} value={f.commune} onChange={set('commune')} />
      <ErrorText error={error} />
      <Button variant="accent" title="Publier l'article" onPress={async () => {
        try {
          await api('/products', { method: 'POST', body: f });
          onDone();
        } catch (e) {
          setError(e);
        }
      }} />
    </View>
  );
}

export default function Account() {
  const { user, logout } = useAuth();
  const meta = useMeta();
  const [listings, setListings] = useState([]);
  const [services, setServices] = useState([]);
  const [form, setForm] = useState('');

  const load = useCallback(() => {
    if (!user) return;
    api('/me/listings').then(setListings).catch(() => {});
    api('/services?mine=1').then(setServices).catch(() => {});
  }, [user]);
  useFocusEffect(load);

  if (!user) {
    return (
      <View style={s.pad}>
        <Empty>Créez un compte pour publier, discuter et reprendre un logement.</Empty>
        <Button title="Se connecter / créer un compte" onPress={() => router.push('/connexion')} />
      </View>
    );
  }
  if (!meta) return null;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <View style={s.panel}>
        <Text style={s.h1}>{user.name}</Text>
        <Text style={s.muted}>Pseudo public : {user.pseudo} · {meta.user_roles[user.role]}</Text>
        <Text style={s.muted}>{user.phone} (visible seulement après déblocage)</Text>
      </View>

      <Button title="Mes reprises de logement" onPress={() => router.push('/reprises')} />

      <Text style={s.h2}>Mes disponibilités (artisan / prestataire)</Text>
      {services.length === 0 && <Text style={s.muted}>Aucun service publié.</Text>}
      {services.map((sv) => (
        <View key={sv.id} style={[s.panel, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '600' }}>{sv.title}</Text>
            <Text style={s.muted}>{sv.available_now ? 'Disponible' : 'Indisponible'}</Text>
          </View>
          <Switch value={sv.available_now} onValueChange={async (v) => { await api(`/services/${sv.id}`, { method: 'PATCH', body: { available_now: v, unavailable_until: '' } }); load(); }} />
        </View>
      ))}
      <View style={s.row}>
        <Button small variant="ghost" title="+ Mes services" onPress={() => setForm(form === 'service' ? '' : 'service')} />
        <Button small variant="ghost" title="+ Vendre un article" onPress={() => setForm(form === 'product' ? '' : 'product')} />
      </View>
      {form === 'service' && <ServiceForm meta={meta} onDone={() => { setForm(''); load(); }} />}
      {form === 'product' && <ProductForm meta={meta} onDone={() => { setForm(''); router.push('/marche'); }} />}

      <Text style={s.h2}>Mes annonces</Text>
      {listings.length === 0 ? <Text style={s.muted}>Aucune annonce.</Text> : listings.map((l) => <ListingCard key={l.id} l={l} meta={meta} />)}

      <Button variant="ghost" title="Se déconnecter" onPress={logout} />
    </ScrollView>
  );
}
