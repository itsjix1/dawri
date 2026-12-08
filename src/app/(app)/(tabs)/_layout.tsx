import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/icon-button';
import { useAuth } from '@/providers/auth-provider';
import { radius, shadow, spacing, useTheme } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Technicians get "Jobs" instead of the customer tabs (href: null hides a tab).
  const role = useAuth().profile?.role;
  const isTechnician = role === 'technician';
  const customerOnly = isTechnician ? null : undefined;
  const bottomPad = Math.max(insets.bottom, spacing.sm);

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '800', fontSize: 22 },
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.accentText,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: styles.label,
        tabBarStyle: [
          styles.bar,
          { backgroundColor: colors.surface, height: 64 + bottomPad, paddingBottom: bottomPad },
          shadow(colors),
        ],
      }}>
      <Tabs.Screen
        name="index"
        options={{
          href: customerOnly,
          title: t('tabs.home'),
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} active="home" inactive="home-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="assets"
        options={{
          href: customerOnly,
          title: t('tabs.assets'),
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} active="layers" inactive="layers-outline" />
          ),
          headerRight: () => (
            <IconButton
              icon="add"
              variant="primary"
              size={40}
              accessibilityLabel={t('assets.add')}
              onPress={() => router.push('/asset/new')}
              style={styles.headerButton}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          href: customerOnly,
          title: t('tabs.bookings'),
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} active="construct" inactive="construct-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="jobs"
        options={{
          href: isTechnician ? undefined : null,
          title: t('tabs.jobs'),
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} active="briefcase" inactive="briefcase-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="admin"
        options={{
          href: role === 'admin' ? undefined : null,
          title: t('tabs.admin'),
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} active="shield-checkmark" inactive="shield-checkmark-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} active="settings" inactive="settings-outline" />
          ),
        }}
      />
    </Tabs>
  );
}

type TabIconProps = { focused: boolean; active: IconName; inactive: IconName };

/** The active tab's icon sits in a sand pill; inactive icons are plain outlines. */
function TabIcon({ focused, active, inactive }: TabIconProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.iconPill, focused && { backgroundColor: colors.primary }]}>
      <Ionicons
        name={focused ? active : inactive}
        size={22}
        color={focused ? colors.onPrimary : colors.textMuted}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 0,
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    paddingTop: spacing.sm,
  },
  iconPill: {
    width: 56,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButton: { marginEnd: spacing.md },
  label: { fontSize: 12, fontWeight: '700', marginTop: spacing.xs },
});
