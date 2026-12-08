import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { RemindersProvider } from '@/providers/reminders-provider';
import { useTheme } from '@/theme';

export default function AppLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    // Reminders live here: they need a signed-in (or guest) user's tasks.
    <RemindersProvider>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '800' },
          contentStyle: { backgroundColor: colors.background },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="edit-profile" options={{ title: t('profile.title') }} />
        <Stack.Screen name="asset/new" options={{ title: t('assets.new.title') }} />
        {/* The asset screen sets its own title (the asset's name). */}
        <Stack.Screen name="asset/[id]/index" options={{ title: '' }} />
        <Stack.Screen name="asset/[id]/edit" options={{ title: t('assets.edit') }} />
        <Stack.Screen name="asset/[id]/odometer" options={{ title: t('odometer.title') }} />
        <Stack.Screen name="task/[id]" options={{ title: t('tasks.detail.title') }} />
        <Stack.Screen name="account/create" options={{ title: t('guest.createAccount') }} />
        <Stack.Screen name="history/new" options={{ title: t('history.add') }} />
        <Stack.Screen name="history/[id]" options={{ title: t('history.edit.title') }} />
        <Stack.Screen name="booking/new" options={{ title: t('bookings.new.title') }} />
        <Stack.Screen name="booking/[id]" options={{ title: t('bookings.detailTitle') }} />
      </Stack>
    </RemindersProvider>
  );
}
