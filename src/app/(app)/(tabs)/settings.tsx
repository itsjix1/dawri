import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { LanguageToggle } from '@/components/language-toggle';
import { ListRow } from '@/components/list-row';
import { RoleBadge } from '@/components/role-badge';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { hasPendingPassword } from '@/features/auth/api';
import { confirmGuestSignOut } from '@/features/auth/guest-alerts';
import { useAuth } from '@/providers/auth-provider';
import { useFeedback } from '@/providers/feedback-provider';
import { useReminders } from '@/providers/reminders-provider';
import { THEME_MODES, useThemeMode } from '@/providers/theme-provider';
import { radius, spacing, useTheme } from '@/theme';
import { logHandled } from '@/lib/log';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { session, isGuest, profile, updateProfile, signOut } = useAuth();
  const { colors } = useTheme();
  const { mode, setMode } = useThemeMode();
  const feedback = useFeedback();
  const reminders = useReminders();
  const [testing, setTesting] = useState(false);
  const remindersOn = reminders.enabled && reminders.permission?.state === 'granted';

  const onTest = async () => {
    setTesting(true);
    try {
      if (await reminders.sendTest()) Alert.alert(t('reminders.test.sentTitle'), t('reminders.test.sentMessage'));
    } catch (e) {
      Alert.alert(t('common.error'), (e as Error).message);
    } finally {
      setTesting(false);
    }
  };
  const [signingOut, setSigningOut] = useState(false);

  const onSignOut = async () => {
    if (isGuest) {
      // A guest's data cannot be recovered after signing out: always warn first.
      const choice = await confirmGuestSignOut(t);
      if (choice === 'createAccount') router.push('/account/create');
      if (choice !== 'signOut') return;
    }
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
            <AppText variant="heading">
              {profile?.full_name || (isGuest ? t('guest.label') : '—')}
            </AppText>
            {isGuest ? (
              <Badge label={t('guest.label')} tone="neutral" />
            ) : (
              <AppText color="textMuted">{session?.user.email}</AppText>
            )}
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
        {isGuest ? null : (
          <View style={styles.roleRow}>
            <AppText variant="caption" color="textMuted">
              {t('settings.role')}
            </AppText>
            {profile ? <RoleBadge role={profile.role} /> : null}
          </View>
        )}
      </Card>

      {isGuest ? (
        <Card variant="highlight">
          <View style={[styles.cardIcon, { backgroundColor: colors.onPrimary }]}>
            <Ionicons name="cloud-upload" size={22} color={colors.primary} />
          </View>
          <AppText variant="heading" color="onPrimary">
            {t('guest.card.title')}
          </AppText>
          <AppText color="onPrimary">{t('guest.card.message')}</AppText>
          <Button
            title={t('guest.createAccount')}
            variant="ghost"
            onPress={() => router.push('/account/create')}
          />
          <View style={styles.linkRow}>
            <AppText color="onPrimary">{t('auth.haveAccount')}</AppText>
            <Link href="/sign-in">
              <AppText variant="label" color="onPrimary" style={styles.underline}>
                {t('auth.signIn')}
              </AppText>
            </Link>
          </View>
        </Card>
      ) : hasPendingPassword(session?.user) ? (
        <Card variant="highlight">
          <AppText variant="heading" color="onPrimary">
            {t('guest.pendingPassword.title')}
          </AppText>
          <AppText color="onPrimary">{t('guest.pendingPassword.message')}</AppText>
          <Button
            title={t('guest.pendingPassword.button')}
            variant="ghost"
            onPress={() => router.push('/account/create')}
          />
        </Card>
      ) : null}

      <AppText variant="label" color="textMuted" style={styles.section}>
        {t('settings.language')}
      </AppText>
      <LanguageToggle
        // Also remember the choice on the server (useful for future server-sent reminders).
        onChanged={(lang) => {
          updateProfile({ preferred_language: lang }).catch((e) =>
            logHandled('Could not save language', e),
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

      <AppText variant="label" color="textMuted" style={styles.section}>
        {t('reminders.settingsTitle')}
      </AppText>
      <SwitchRow
        label={t('reminders.toggle')}
        hint={
          reminders.permission?.state === 'denied'
            ? t('reminders.toggleBlocked')
            : t('reminders.toggleHint')
        }
        value={remindersOn}
        onChange={(on) => void reminders.setEnabled(on)}
      />
      <Button title={t('reminders.test.button')} variant="ghost" onPress={onTest} loading={testing} />

      <AppText variant="label" color="textMuted" style={styles.section}>
        {t('settings.feedback')}
      </AppText>
      <SwitchRow
        label={t('settings.sounds')}
        hint={t('settings.soundsHint')}
        value={feedback.soundsOn}
        onChange={(on) => {
          feedback.setSoundsOn(on);
          // Turning it on plays a sample, so the user hears what they enabled.
          if (on) feedback.play('created');
        }}
      />
      <SwitchRow
        label={t('settings.vibration')}
        hint={t('settings.vibrationHint')}
        value={feedback.vibrationOn}
        onChange={feedback.setVibrationOn}
      />

      {profile?.role === 'customer' ? (
        <>
          <AppText variant="label" color="textMuted" style={styles.section}>
            {t('apply.section')}
          </AppText>
          <ListRow
            icon="hammer"
            title={t('apply.title')}
            subtitle={t('apply.rowSubtitle')}
            onPress={() => router.push('/technician/apply')}
          />
        </>
      ) : null}

      <AppText variant="label" color="textMuted" style={styles.section}>
        {t('settings.aboutSection')}
      </AppText>
      <ListRow icon="information-circle" title={t('about.title')} onPress={() => router.push('/about')} />
      <ListRow icon="lock-closed" title={t('legal.privacy.title')} onPress={() => router.push('/legal/privacy')} />
      <ListRow icon="document-text" title={t('legal.terms.title')} onPress={() => router.push('/legal/terms')} />

      <View style={styles.spacer} />
      <Button
        title={t('auth.signOut')}
        variant="danger"
        onPress={onSignOut}
        loading={signingOut}
      />
      <Button
        title={t('deleteAccount.title')}
        variant="ghost"
        onPress={() => router.push('/account/delete')}
        disabled={signingOut}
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
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
