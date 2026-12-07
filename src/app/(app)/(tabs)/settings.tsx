import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LanguageToggle } from '@/components/language-toggle';
import { RoleBadge } from '@/components/role-badge';
import { Screen } from '@/components/screen';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing, useTheme } from '@/theme';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { session, profile, updateProfile, signOut } = useAuth();
  const { isRTL } = useLanguage();
  const { colors } = useTheme();
  const [signingOut, setSigningOut] = useState(false);

  const onSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } catch (e) {
      Alert.alert(t('common.error'), (e as Error).message);
      setSigningOut(false);
    }
  };

  return (
    <Screen edges={[]}>
      <AppText variant="label" color="textMuted">
        {t('settings.language')}
      </AppText>
      <LanguageToggle
        // Also remember the choice on the server (useful for future server-sent reminders).
        onChanged={(lang) => {
          updateProfile({ preferred_language: lang }).catch((e) =>
            console.warn('Could not save language', e),
          );
        }}
      />

      <AppText variant="label" color="textMuted" style={styles.section}>
        {t('settings.profile')}
      </AppText>
      <Card>
        <AppText variant="heading">{profile?.full_name || '—'}</AppText>
        <AppText color="textMuted">{session?.user.email}</AppText>
        {profile?.phone ? <AppText color="textMuted">{profile.phone}</AppText> : null}
        {profile?.city ? <AppText color="textMuted">{profile.city}</AppText> : null}
        <View style={styles.roleRow}>
          <AppText variant="caption" color="textMuted">
            {t('settings.role')}
          </AppText>
          {profile ? <RoleBadge role={profile.role} /> : null}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/edit-profile')}
          style={[styles.link, { borderTopColor: colors.border }]}>
          <AppText variant="label" color="primary">
            {t('settings.editProfile')}
          </AppText>
          {/* Chevron points "forward": right in English, left in Arabic. */}
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={18}
            color={colors.primary}
          />
        </Pressable>
      </Card>

      <View style={styles.spacer} />
      <Button
        title={t('auth.signOut')}
        variant="danger"
        onPress={onSignOut}
        loading={signingOut}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.sm },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  spacer: { flex: 1 },
});
