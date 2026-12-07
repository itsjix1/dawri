import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { RoleBadge } from '@/components/role-badge';
import { Screen } from '@/components/screen';
import type { UserRole } from '@/features/profile/types';
import { useAuth } from '@/providers/auth-provider';
import { spacing, useTheme } from '@/theme';

const ROLE_ICON: Record<UserRole, keyof typeof Ionicons.glyphMap> = {
  customer: 'shield-checkmark-outline',
  technician: 'construct-outline',
  admin: 'briefcase-outline',
};

export default function HomeScreen() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { colors } = useTheme();

  if (!profile) {
    return (
      <Screen edges={[]}>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  const name = profile.full_name.split(' ')[0];

  return (
    <Screen edges={[]}>
      <View style={styles.header}>
        <AppText variant="title">
          {name ? t('home.greeting', { name }) : t('home.greetingNoName')}
        </AppText>
        <RoleBadge role={profile.role} />
      </View>

      {/* Each role gets its own home content; real features arrive in later phases. */}
      <Card>
        <View style={styles.cardTitle}>
          <Ionicons name={ROLE_ICON[profile.role]} size={24} color={colors.primary} />
          <AppText variant="heading">{t(`home.${profile.role}.title`)}</AppText>
        </View>
        <AppText color="textMuted">{t(`home.${profile.role}.body`)}</AppText>
        <AppText variant="caption" color="warning">
          {t('common.comingSoon')}
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
