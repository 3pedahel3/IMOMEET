import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { C } from '../../src/ui';

const icon = (glyph) => ({ color }) => <Text style={{ color, fontSize: 20 }}>{glyph}</Text>;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: C.primary },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: C.primary,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Logements', headerTitle: 'IMOMEET', tabBarIcon: icon('⌂') }} />
      <Tabs.Screen name="marche" options={{ title: 'Marché', headerTitle: 'Matériaux & artisans', tabBarIcon: icon('⚒') }} />
      <Tabs.Screen name="publier" options={{ title: 'Publier', headerTitle: 'Publier une annonce', tabBarIcon: icon('＋') }} />
      <Tabs.Screen name="messages" options={{ title: 'Messages', tabBarIcon: icon('✉') }} />
      <Tabs.Screen name="compte" options={{ title: 'Compte', headerTitle: 'Mon espace', tabBarIcon: icon('☺') }} />
    </Tabs>
  );
}
