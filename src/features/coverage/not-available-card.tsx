import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FormError } from '@/components/form-error';
import { bookingErrorKey } from '@/features/bookings/rules';
import type { AssetType } from '@/features/maintenance/types';
import { devErrorDetail, friendlyError } from '@/lib/errors';
import { logHandled } from '@/lib/log';
import { useFeedback } from '@/providers/feedback-provider';
import { radius, spacing, useTheme } from '@/theme';

import { requestAreaNotification } from './api';

type Props = {
  assetType: AssetType;
  /** City code (e.g. 'basra'). */
  city: string;
  /** The district the customer typed, if any. */
  area: string | null;
  serviceId: string | null;
};

/** No technician works here yet: explain it and offer "Notify me" (saved for the admin). */
export function NotAvailableCard({ assetType, city, area, serviceId }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { play } = useFeedback();
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<{ message: string; detail?: string } | null>(null);

  const onNotify = async () => {
    setState('saving');
    setError(null);
    try {
      await requestAreaNotification({ assetType, city, area: area?.trim() || null, serviceId });
      play('success');
      setState('saved');
    } catch (e) {
      play('error');
      logHandled('request_area_notification failed', e);
      const key = bookingErrorKey(e);
      setError({ message: key ? t(key) : friendlyError(e, t), detail: devErrorDetail(e) });
      setState('idle');
    }
  };

  return (
    <Card accessibilityRole="alert">
      <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
        <Ionicons name="location" size={22} color={colors.onSecondary} />
      </View>
      <AppText variant="heading">{t('coverage.title')}</AppText>
      <AppText color="textMuted">
        {t(`coverage.message.${assetType}`, { city: t(`cities.${city}`) })}
      </AppText>
      {state === 'saved' ? (
        <View style={styles.row}>
          <Ionicons name="checkmark-circle" size={20} color={colors.accentText} />
          <AppText color="accentText" style={styles.flex}>
            {t('coverage.saved')}
          </AppText>
        </View>
      ) : (
        <>
          <FormError message={error?.message ?? null} detail={error?.detail} />
          <Button title={t('coverage.notifyMe')} variant="secondary" onPress={onNotify} loading={state === 'saving'} />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
