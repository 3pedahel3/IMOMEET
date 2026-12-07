import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { api, getMeta } from './api';

export const C = {
  primary: '#0b5d4b',
  accent: '#f28c28',
  bg: '#f6f7f5',
  text: '#1c2421',
  muted: '#66706c',
  border: '#e2e6e3',
  white: '#fff',
};

export const fcfa = (n) => (n === null || n === undefined ? '—' : `${Number(n).toLocaleString('fr-FR')} FCFA`);

export function moveOutLabel(d) {
  if (!d) return '';
  const n = Math.ceil((new Date(`${d}T00:00:00`) - new Date(new Date().toDateString())) / 86400000);
  if (n < 0) return 'Déjà libéré';
  if (n === 0) return "Libre aujourd'hui";
  if (n < 7) return `Libre dans ${n} j`;
  if (n < 31) return `Libre dans ${Math.round(n / 7)} sem.`;
  return `Libre dans ${Math.round(n / 30)} mois`;
}

export function useMeta() {
  const [meta, setMeta] = useState(null);
  useEffect(() => {
    getMeta().then(setMeta).catch(() => {});
  }, []);
  return meta;
}

export function Button({ title, onPress, variant = 'primary', disabled, small, style }) {
  const bg = { primary: C.primary, accent: C.accent, ghost: C.white }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, variant === 'ghost' && s.btnGhost, small && s.btnSmall, style]}
    >
      <Text style={[s.btnText, variant === 'ghost' && { color: C.text }, small && { fontSize: 13 }]}>{title}</Text>
    </Pressable>
  );
}

export function Input(props) {
  return <TextInput placeholderTextColor="#9aa39f" {...props} style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }, props.style]} />;
}

export const Label = ({ children }) => <Text style={s.label}>{children}</Text>;

/** Sélecteur à pastilles (remplace un <select>). */
export function Chips({ options, value, onChange, multiple }) {
  const isOn = (k) => (multiple ? value.includes(k) : value === k);
  const toggle = (k) => {
    if (!multiple) return onChange(value === k ? '' : k);
    onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
      {options.map(([k, label]) => (
        <Pressable key={k} onPress={() => toggle(k)} style={[s.chip, isOn(k) && s.chipOn]}>
          <Text style={[s.chipText, isOn(k) && { color: C.white }]}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export const Loading = () => <ActivityIndicator style={{ margin: 30 }} color={C.primary} />;
export const ErrorText = ({ error }) => (error ? <Text style={s.error}>{String(error.message || error)}</Text> : null);
export const Empty = ({ children }) => <Text style={s.empty}>{children}</Text>;

const KIND = { demenagement: ['Reprise', C.accent], location: ['Location', C.primary], vente: ['Vente', '#2563eb'], nouvelle_construction: ['Neuf', '#7c3aed'] };

export function ListingCard({ l, meta }) {
  const [label, color] = KIND[l.kind] || ['', C.primary];
  return (
    <Pressable style={s.card} onPress={() => router.push(`/annonce/${l.id}`)}>
      <View style={s.cardMedia}>
        {l.cover ? <Image source={{ uri: l.cover }} style={StyleSheet.absoluteFill} /> : <Text style={{ fontSize: 40, color: '#9fb5ab' }}>⌂</Text>}
        <Text style={[s.badge, { backgroundColor: color }]}>{label}</Text>
        {l.has_virtual_tour && <Text style={[s.badge, { left: undefined, right: 8, backgroundColor: 'rgba(0,0,0,.7)' }]}>Visite virtuelle</Text>}
      </View>
      <View style={{ padding: 12, gap: 2 }}>
        <Text style={s.price}>{fcfa(l.price)}{l.kind !== 'vente' && <Text style={s.muted}> / mois</Text>}</Text>
        <Text style={s.cardTitle} numberOfLines={2}>{l.title}</Text>
        <Text style={s.muted}>{l.quartier ? `${l.quartier}, ` : ''}{l.commune} · {meta?.property_types[l.property_type]}{l.bedrooms ? ` · ${l.bedrooms} ch.` : ''}</Text>
        {l.kind === 'demenagement' && (
          <Text style={{ color: '#d97314', fontWeight: '600', marginTop: 2 }}>
            {moveOutLabel(l.move_out_date)}{l.deposit_amount ? ` · caution ${fcfa(l.deposit_amount)}` : ''}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** Signaler une annonce, un service, un article ou une conversation. */
export function ReportLink({ type, id, label = 'Signaler' }) {
  const meta = useMeta();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('arnaque');
  const [details, setDetails] = useState('');
  if (!meta) return null;
  if (!open) return <Text onPress={() => setOpen(true)} style={{ color: C.muted, marginTop: 6 }}>⚑ {label}</Text>;
  return (
    <View style={{ gap: 8, backgroundColor: '#fff8f0', padding: 10, borderRadius: 10 }}>
      <Chips options={Object.entries(meta.report_reasons)} value={reason} onChange={(v) => v && setReason(v)} />
      <Input multiline placeholder="Précisez (facultatif)" value={details} onChangeText={setDetails} />
      <Button small variant="accent" title="Envoyer le signalement" onPress={async () => {
        try {
          const r = await api('/reports', { method: 'POST', body: { target_type: type, target_id: id, reason, details } });
          Alert.alert('Merci', r.message);
          setOpen(false);
        } catch (e) {
          Alert.alert('Signalement', e.message);
        }
      }} />
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: 16, gap: 12 },
  h1: { fontSize: 22, fontWeight: '700', color: C.text },
  h2: { fontSize: 17, fontWeight: '700', color: C.text, marginTop: 8 },
  muted: { color: C.muted, fontSize: 13 },
  label: { fontWeight: '600', color: C.text, marginTop: 6 },
  input: { backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: C.text },
  btn: { borderRadius: 10, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center' },
  btnGhost: { borderWidth: 1, borderColor: C.border },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12 },
  btnText: { color: C.white, fontWeight: '700', fontSize: 15 },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.white, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 },
  chipOn: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { color: C.text, fontSize: 13 },
  error: { color: '#8a1f1f', backgroundColor: '#fdecec', padding: 10, borderRadius: 8 },
  empty: { color: C.muted, textAlign: 'center', padding: 30 },
  card: { backgroundColor: C.white, borderRadius: 14, overflow: 'hidden', marginBottom: 14, elevation: 1, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  cardMedia: { height: 170, backgroundColor: '#e6efe9', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '600', color: C.text },
  price: { fontSize: 17, fontWeight: '700', color: C.primary },
  badge: { position: 'absolute', top: 8, left: 8, color: C.white, fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  panel: { backgroundColor: C.white, borderRadius: 14, padding: 14, gap: 8, borderWidth: 1, borderColor: C.border },
  info: { backgroundColor: '#eef6ff', color: '#1e3a5f', padding: 12, borderRadius: 10, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
});
