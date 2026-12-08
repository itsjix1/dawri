import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { SwitchRow } from '@/components/switch-row';
import { deleteMyAccount } from '@/features/auth/api';
import { cancelReminders } from '@/features/reminders/scheduler';
import { friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/auth-provider';
import { radius, spacing, useTheme } from '@/theme';

const WHAT_IS_DELETED = ['profile', 'assets', 'history', 'bookings', 'ratings'] as const;

/** "Delete my account": explains exactly what goes, needs a tick and a final confirmation. */
export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { isGuest } = useAuth();
  const [understood, setUnderstood] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setDeleting(true);
    setError(null);
    try {
      await cancelReminders();
      await deleteMyAccount();
      // Signed out: the app opens Home with a fresh, empty guest session.
    } catch (e) {
      setError(friendlyError(e, t));
      setDeleting(false);
    }
  };

  const onDelete = () =>
    Alert.alert(t('deleteAccount.confirmTitle'), t('deleteAccount.confirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('deleteAccount.confirmButton'), style: 'destructive', onPress: () => void run() },
    ]);

  return (
    <Screen edges={['bottom']}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name="warning" size={32} color={colors.danger} />
      </View>
      <AppText variant="title">{t('deleteAccount.title')}</AppText>
      <AppText color="textMuted">{isGuest ? t('deleteAccount.introGuest') : t('deleteAccount.intro')}</AppText>
      <Card>
        {WHAT_IS_DELETED.map((item) => (
          <View key={item} style={styles.item}>
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
            <AppText style={styles.flex}>{t(`deleteAccount.items.${item}`)}</AppText>
          </View>
        ))}
      </Card>
      <AppText color="textMuted">{t('deleteAccount.note')}</AppText>
      <SwitchRow label={t('deleteAccount.understand')} value={understood} onChange={setUnderstood} />
      {error ? (
        <AppText color="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
      <Button
        title={t('deleteAccount.button')}
        variant="danger"
        onPress={onDelete}
        disabled={!understood}
        loading={deleting}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  icon: { width: 64, height: 64, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
