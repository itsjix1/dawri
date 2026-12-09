import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/providers/auth-provider';
import { RemindersProvider } from '@/providers/reminders-provider';
import { useTheme } from '@/theme';

export default function AppLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isAdmin = useAuth().profile?.role === 'admin';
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
        <Stack.Screen name="account/delete" options={{ title: t('deleteAccount.title') }} />
        <Stack.Screen name="about" options={{ title: t('about.title') }} />
        <Stack.Screen name="legal/privacy" options={{ title: t('legal.privacy.title') }} />
        <Stack.Screen name="legal/terms" options={{ title: t('legal.terms.title') }} />
        <Stack.Screen name="technician/apply" options={{ title: t('apply.title') }} />
        {/* Admin screens only exist for admins (the database checks again). */}
        <Stack.Protected guard={isAdmin}>
          <Stack.Screen name="admin/services" options={{ title: t('admin.services.title') }} />
          <Stack.Screen name="admin/service/[id]" options={{ title: t('admin.services.editTitle') }} />
          <Stack.Screen name="admin/technicians" options={{ title: t('admin.technicians.title') }} />
          <Stack.Screen name="admin/technician/[id]" options={{ title: t('admin.technicians.editTitle') }} />
          <Stack.Screen name="admin/bookings" options={{ title: t('admin.bookings.title') }} />
          <Stack.Screen name="admin/applications" options={{ title: t('admin.applications.title') }} />
          <Stack.Screen name="admin/application/[id]" options={{ title: t('admin.applications.reviewTitle') }} />
          <Stack.Screen name="admin/area-requests" options={{ title: t('admin.areaRequests.title') }} />
          <Stack.Screen name="admin/templates" options={{ title: t('admin.templates.title') }} />
          <Stack.Screen name="admin/template/[id]" options={{ title: t('admin.templates.editTitle') }} />
        </Stack.Protected>
      </Stack>
    </RemindersProvider>
  );
}
