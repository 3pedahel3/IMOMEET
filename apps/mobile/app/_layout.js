import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../src/auth';
import { C } from '../src/ui';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: C.primary },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="annonce/[id]" options={{ title: 'Annonce' }} />
        <Stack.Screen name="conversation/[id]" options={{ title: 'Discussion' }} />
        <Stack.Screen name="connexion" options={{ title: 'Connexion', presentation: 'modal' }} />
        <Stack.Screen name="reprises" options={{ title: 'Reprises de logement' }} />
        <Stack.Screen name="paiement" options={{ headerShown: false }} />
      </Stack>
    </AuthProvider>
  );
}
