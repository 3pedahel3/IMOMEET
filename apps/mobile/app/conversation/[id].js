import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { api, payAndWait } from '../../src/api';
import { Button, C, ErrorText, Input, ReportLink, fcfa, s } from '../../src/ui';

export default function Conversation() {
  const { id } = useLocalSearchParams();
  const [conv, setConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const lastId = useRef(0);
  const listRef = useRef(null);

  const poll = async () => {
    try {
      const d = await api(`/conversations/${id}?after=${lastId.current}`);
      setConv(d.conversation);
      if (d.messages.length) {
        lastId.current = d.messages[d.messages.length - 1].id;
        setMessages((m) => [...m, ...d.messages]);
      }
    } catch (e) {
      setError(e);
    }
  };
  useEffect(() => {
    poll();
    const t = setInterval(poll, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const send = async () => {
    if (!text.trim()) return;
    try {
      const m = await api(`/conversations/${id}/messages`, { method: 'POST', body: { body: text } });
      if (m.masked) Alert.alert('Coordonnées masquées', 'Pour échanger vos contacts, utilisez le déblocage sécurisé IMOMEET.');
      lastId.current = Math.max(lastId.current, m.id);
      setMessages((list) => [...list, m]);
      setText('');
    } catch (e) {
      setError(e);
    }
  };

  const unlock = async () => {
    try {
      const p = await payAndWait('/payments', { purpose: 'contact_unlock', context_type: conv.context.type, context_id: conv.context.id });
      if (p.status === 'paid') Alert.alert('Contact débloqué', 'Les coordonnées sont visibles sur la fiche.');
      poll();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: conv?.other.pseudo || 'Discussion' }} />
      {conv && (
        <View style={{ padding: 12, backgroundColor: C.white, borderBottomWidth: 1, borderColor: C.border, gap: 6 }}>
          <Text style={s.muted} numberOfLines={1}>À propos de : {conv.context.title}</Text>
          {conv.my_role === 'demandeur' && !conv.contact_unlocked && conv.context.contact_fee ? (
            <Button small variant="accent" title={`Débloquer le contact (${fcfa(conv.context.contact_fee)})`} onPress={unlock} />
          ) : conv.contact_unlocked ? <Text style={{ color: C.primary, fontWeight: '600' }}>Contact débloqué</Text> : null}
          <ReportLink type="conversation" id={conv.id} />
        </View>
      )}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ padding: 12, gap: 8 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListHeaderComponent={<Text style={[s.muted, { textAlign: 'center', marginBottom: 6 }]}>Conversation anonyme : numéros, emails et liens WhatsApp sont masqués jusqu'au déblocage.</Text>}
        renderItem={({ item: m }) => m.is_system ? (
          <Text style={{ alignSelf: 'center', textAlign: 'center', color: C.muted, fontSize: 12, backgroundColor: '#eef1ef', padding: 8, borderRadius: 10 }}>{m.body}</Text>
        ) : (
          <View style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: m.mine ? C.primary : C.white, padding: 10, borderRadius: 14, borderWidth: m.mine ? 0 : 1, borderColor: C.border }}>
            <Text style={{ color: m.mine ? C.white : C.text }}>{m.body}</Text>
          </View>
        )}
      />
      <ErrorText error={error} />
      <View style={{ flexDirection: 'row', gap: 8, padding: 10, backgroundColor: C.white }}>
        <Input style={{ flex: 1 }} value={text} onChangeText={setText} placeholder="Votre message…" onSubmitEditing={send} />
        <Button small title="Envoyer" onPress={send} />
      </View>
    </KeyboardAvoidingView>
  );
}
