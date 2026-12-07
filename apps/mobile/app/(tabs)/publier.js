import { useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Button, Chips, Empty, ErrorText, Input, Label, Loading, s, useMeta } from '../../src/ui';

const INITIAL = { kind: 'demenagement', title: '', property_type: 'appartement', commune: '', quartier: '', price: '', deposit_months: '2', advance_months: '2', bedrooms: '1', bathrooms: '1', surface: '', move_out_date: '', available_from: '', landlord_name: '', landlord_phone: '', virtual_tour_url: '', description: '' };

export default function Publish() {
  const { user } = useAuth();
  const meta = useMeta();
  const [f, setF] = useState(INITIAL);
  const [features, setFeatures] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <View style={s.pad}>
        <Empty>Connectez-vous pour publier une annonce.</Empty>
        <Button title="Se connecter" onPress={() => router.push('/connexion')} />
      </View>
    );
  }
  if (!meta) return <Loading />;
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const isMove = f.kind === 'demenagement';

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, quality: 0.7 });
    if (!r.canceled) setPhotos(r.assets.slice(0, 10));
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const form = new FormData();
    Object.entries(f).forEach(([k, v]) => v !== '' && form.append(k, v));
    form.append('features', JSON.stringify(features));
    photos.forEach((p, i) => form.append('photos', { uri: p.uri, name: p.fileName || `photo-${i}.jpg`, type: p.mimeType || 'image/jpeg' }));
    try {
      const l = await api('/listings', { method: 'POST', form });
      setF(INITIAL);
      setFeatures([]);
      setPhotos([]);
      router.push(`/annonce/${l.id}`);
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Chips options={Object.entries(meta.listing_kinds)} value={f.kind} onChange={(k) => k && set('kind')(k)} />
      {isMove && <Text style={s.info}>Vous déménagez ? Un nouveau locataire reprend votre logement et vous rembourse votre caution, après accord de votre propriétaire.</Text>}
      <Label>Titre</Label>
      <Input value={f.title} onChangeText={set('title')} placeholder="Ex. Je quitte mon 3 pièces à Angré" />
      <Label>Type de bien</Label>
      <Chips options={Object.entries(meta.property_types)} value={f.property_type} onChange={(v) => v && set('property_type')(v)} />
      <Label>Commune</Label>
      <Chips options={Object.keys(meta.zones).map((c) => [c, c])} value={f.commune} onChange={(c) => setF((x) => ({ ...x, commune: c, quartier: '' }))} />
      {f.commune ? (
        <>
          <Label>Quartier</Label>
          <Chips options={meta.zones[f.commune].map((q) => [q, q])} value={f.quartier} onChange={set('quartier')} />
        </>
      ) : null}
      <Label>{f.kind === 'vente' ? 'Prix de vente (FCFA)' : 'Loyer mensuel (FCFA)'}</Label>
      <Input keyboardType="numeric" value={f.price} onChangeText={set('price')} />
      {f.kind !== 'vente' && (
        <View style={s.row}>
          <View style={{ flex: 1 }}><Label>Caution (mois)</Label><Input keyboardType="numeric" value={f.deposit_months} onChangeText={set('deposit_months')} /></View>
          <View style={{ flex: 1 }}><Label>Avance (mois)</Label><Input keyboardType="numeric" value={f.advance_months} onChangeText={set('advance_months')} /></View>
        </View>
      )}
      <View style={s.row}>
        <View style={{ flex: 1 }}><Label>Chambres</Label><Input keyboardType="numeric" value={f.bedrooms} onChangeText={set('bedrooms')} /></View>
        <View style={{ flex: 1 }}><Label>Salles d'eau</Label><Input keyboardType="numeric" value={f.bathrooms} onChangeText={set('bathrooms')} /></View>
        <View style={{ flex: 1 }}><Label>m²</Label><Input keyboardType="numeric" value={f.surface} onChangeText={set('surface')} /></View>
      </View>
      {isMove ? (
        <>
          <Label>Date du déménagement (AAAA-MM-JJ)</Label>
          <Input value={f.move_out_date} onChangeText={set('move_out_date')} placeholder="2027-01-31" />
          <Label>Propriétaire (privé, jamais affiché)</Label>
          <Input value={f.landlord_name} onChangeText={set('landlord_name')} placeholder="Nom" />
          <Input value={f.landlord_phone} onChangeText={set('landlord_phone')} placeholder="Téléphone" keyboardType="phone-pad" />
        </>
      ) : (
        <>
          <Label>Disponible à partir du (AAAA-MM-JJ)</Label>
          <Input value={f.available_from} onChangeText={set('available_from')} />
        </>
      )}
      <Label>Équipements</Label>
      <Chips multiple options={Object.entries(meta.features)} value={features} onChange={setFeatures} />
      <Label>Description</Label>
      <Input multiline value={f.description} onChangeText={set('description')} />
      <Label>Visite virtuelle payante (lien vidéo / 360°, optionnel)</Label>
      <Input value={f.virtual_tour_url} onChangeText={set('virtual_tour_url')} placeholder="https://…" autoCapitalize="none" />
      <Button variant="ghost" title={`Ajouter des photos (${photos.length}/10)`} onPress={pick} />
      <ScrollView horizontal>{photos.map((p) => <Image key={p.uri} source={{ uri: p.uri }} style={{ width: 80, height: 60, borderRadius: 8, marginRight: 6 }} />)}</ScrollView>
      <ErrorText error={error} />
      <Button variant="accent" disabled={busy} title={busy ? 'Publication…' : "Publier l'annonce"} onPress={submit} />
    </ScrollView>
  );
}
