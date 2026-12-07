import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../src/auth';
import { API_BASE } from '../src/api';
import { Button, Chips, ErrorText, Input, Label, s, useMeta } from '../src/ui';

export default function Login() {
  const { login, register } = useAuth();
  const meta = useMeta();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', phone: '', password: '', role: 'particulier' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await login(f.phone, f.password);
      else await register(f);
      router.back();
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Chips options={[['login', 'Connexion'], ['register', 'Créer un compte']]} value={mode} onChange={(m) => m && setMode(m)} />
      {mode === 'register' && (
        <>
          <Text style={s.muted}>Un pseudo public vous est attribué : votre nom et votre numéro restent privés.</Text>
          <Label>Nom complet</Label>
          <Input value={f.name} onChangeText={set('name')} />
          <Label>Vous êtes</Label>
          {meta && <Chips options={Object.entries(meta.user_roles)} value={f.role} onChange={(v) => v && set('role')(v)} />}
        </>
      )}
      <Label>Téléphone</Label>
      <Input value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="07 00 00 00 00" />
      <Label>Mot de passe</Label>
      <Input value={f.password} onChangeText={set('password')} secureTextEntry />
      <ErrorText error={error} />
      <Button disabled={busy} title={mode === 'login' ? 'Se connecter' : 'Créer mon compte'} onPress={submit} />
      <Text style={[s.muted, { fontSize: 11 }]}>Serveur : {API_BASE}</Text>
    </ScrollView>
  );
}
