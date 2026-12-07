import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { LanguageToggle } from '@/components/language-toggle';
import { RoleBadge } from '@/components/role-badge';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { useAuth } from '@/providers/auth-provider';
import { THEME_MODES, useThemeMode } from '@/providers/theme-provider';
import { spacing } from '@/theme';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { session, profile, updateProfile, signOut } = useAuth();
  const { mode, setMode } = useThemeMode();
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
        {t('settings.profile')}
      </AppText>
      <Card>
        <View style={styles.nameRow}>
          <Avatar name={profile?.full_name ?? ''} url={profile?.avatar_url} />
          <View style={styles.flex}>
            <AppText variant="heading">{profile?.full_name || '—'}</AppText>
            <AppText color="textMuted">{session?.user.email}</AppText>
          </View>
          <IconButton
            icon="pencil"
            variant="primary"
            accessibilityLabel={t('settings.editProfile')}
            onPress={() => router.push('/edit-profile')}
          />
        </View>
        {profile?.phone ? <AppText color="textMuted">{profile.phone}</AppText> : null}
        {profile?.city ? <AppText color="textMuted">{profile.city}</AppText> : null}
        <View style={styles.roleRow}>
          <AppText variant="caption" color="textMuted">
            {t('settings.role')}
          </AppText>
          {profile ? <RoleBadge role={profile.role} /> : null}
        </View>
      </Card>

      <AppText variant="label" color="textMuted" style={styles.section}>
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
        {t('settings.appearance')}
      </AppText>
      <SegmentedControl
        options={THEME_MODES.map((m) => ({ value: m, label: t(`themes.${m}`) }))}
        value={mode}
        onChange={setMode}
      />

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
  flex: { flex: 1, gap: spacing.xs },
  section: { marginTop: spacing.sm },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  spacer: { flex: 1, minHeight: spacing.lg },
});
