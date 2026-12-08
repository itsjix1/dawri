import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Card } from '@/components/card';
import { ErrorState } from '@/components/error-state';
import { RoleBadge } from '@/components/role-badge';
import { Screen } from '@/components/screen';
import { errorDetail, profileErrorMessage } from '@/features/profile/errors';
import type { UserRole } from '@/features/profile/types';
import { useAuth } from '@/providers/auth-provider';
import { radius, spacing, useTheme } from '@/theme';

const ROLE_ICON: Record<UserRole, keyof typeof Ionicons.glyphMap> = {
  customer: 'shield-checkmark',
  technician: 'construct',
  admin: 'briefcase',
};

export default function HomeScreen() {
  const { t } = useTranslation();
  const { profile, profileStatus, profileError, retryProfile } = useAuth();
  const { colors } = useTheme();

  if (profileStatus === 'error') {
    return (
      <Screen edges={[]}>
        <ErrorState
          title={t('profile.loadError.title')}
          message={profileErrorMessage(profileError, t)}
          detail={errorDetail(profileError)}
          onRetry={retryProfile}
        />
      </Screen>
    );
  }

  // Only while a request is actually running (it times out after 15 s).
  if (!profile) {
    return (
      <Screen edges={[]}>
        <ActivityIndicator color={colors.primary} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }

  const name = profile.full_name.split(' ')[0];

  return (
    <Screen edges={[]}>
      <View style={styles.header}>
        <AppText variant="display">
          {name ? t('home.greeting', { name }) : t('home.greetingNoName')}
        </AppText>
        <RoleBadge role={profile.role} />
      </View>

      {/* Each role gets its own home content; real features arrive in later phases. */}
      <Card variant="highlight">
        <View style={[styles.iconCircle, { backgroundColor: colors.onPrimary }]}>
          <Ionicons name={ROLE_ICON[profile.role]} size={26} color={colors.primary} />
        </View>
        <AppText variant="heading" color="onPrimary">
          {t(`home.${profile.role}.title`)}
        </AppText>
        <AppText color="onPrimary">{t(`home.${profile.role}.body`)}</AppText>
      </Card>

      <Badge label={t('common.comingSoon')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
});
