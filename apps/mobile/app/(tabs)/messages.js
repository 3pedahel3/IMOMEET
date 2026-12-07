import { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Button, C, Empty, s } from '../../src/ui';

export default function Messages() {
  const { user } = useAuth();
  const [list, setList] = useState([]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return undefined;
      const load = () => api('/conversations').then(setList).catch(() => {});
      load();
      const t = setInterval(load, 10000);
      return () => clearInterval(t);
    }, [user]),
  );

  if (!user) {
    return (
      <View style={s.pad}>
        <Empty>Connectez-vous pour discuter avec les annonceurs.</Empty>
        <Button title="Se connecter" onPress={() => router.push('/connexion')} />
      </View>
    );
  }
  return (
    <FlatList
      style={s.screen}
      data={list}
      keyExtractor={(c) => String(c.id)}
      ListEmptyComponent={<Empty>Aucune conversation. Contactez un annonceur depuis une annonce.</Empty>}
      renderItem={({ item: c }) => (
        <Pressable onPress={() => router.push(`/conversation/${c.id}`)} style={{ backgroundColor: C.white, padding: 14, borderBottomWidth: 1, borderColor: C.border }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '700' }}>{c.other.pseudo}</Text>
            {c.unread > 0 && <Text style={{ backgroundColor: C.accent, color: C.white, borderRadius: 10, paddingHorizontal: 7, overflow: 'hidden' }}>{c.unread}</Text>}
          </View>
          <Text style={s.muted} numberOfLines={1}>{c.context.title}</Text>
          <Text numberOfLines={1}>{c.last_message?.body}</Text>
        </Pressable>
      )}
    />
  );
}
