import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { getAsset, raiseOdometer } from '@/features/assets/api';
import { MAX_ODOMETER_KM, parseWholeNumber } from '@/features/assets/form';
import type { Asset } from '@/features/assets/types';
import { listTasks, type TaskWithContext } from '@/features/maintenance/api';
import { todayISO } from '@/features/maintenance/dates';
import { dueText, localized, STATUS_TONE } from '@/features/maintenance/display';
import { withStatus } from '@/features/maintenance/task-view';
import { friendlyError } from '@/lib/errors';
import { formatDate, formatNumber } from '@/lib/format';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing } from '@/theme';

/**
 * Quick "what does the odometer say now?" screen (also opened by the monthly reminder).
 * Mileage tasks are recalculated from the new reading straight away (statuses are
 * computed, never stored).
 */
export default function OdometerScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(`odometer:${id}`, async () => {
    const [asset, tasks] = await Promise.all([getAsset(id), listTasks(id)]);
    return { asset, tasks };
  });
  return (
    <Screen edges={['bottom']}>
      <QueryBoundary query={query}>
        {({ asset, tasks }) =>
          asset.car_details ? (
            <OdometerForm asset={asset} tasks={tasks} reload={query.reload} />
          ) : (
            <EmptyState icon="speedometer" title={t('odometer.notACar')} message={t('odometer.notACarMessage')} />
          )
        }
      </QueryBoundary>
    </Screen>
  );
}

function OdometerForm({ asset, tasks, reload }: { asset: Asset; tasks: TaskWithContext[]; reload: () => void }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { play } = useFeedback();
  const current = asset.car_details!.odometer_km;
  const [text, setText] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Live preview: what the mileage tasks look like with the typed reading.
  const typed = parseWholeNumber(text.trim());
  const previewKm = typed !== null && typed >= current && typed <= MAX_ODOMETER_KM ? typed : current;
  const today = todayISO();
  const mileageTasks = tasks
    .filter((task) => task.template.trigger === 'mileage')
    .map((task) =>
      withStatus({ ...task, asset: { ...task.asset, car_details: { odometer_km: previewKm } } }, today),
    );

  const onSave = async () => {
    if (typed === null || typed > MAX_ODOMETER_KM) {
      setFieldError(t('odometer.invalid'));
      return;
    }
    if (typed < current) {
      setFieldError(t('odometer.lower', { km: formatNumber(current, language) }));
      return;
    }
    setFieldError(null);
    setSaveError(null);
    setSaving(true);
    try {
      await raiseOdometer(asset.id, current, typed);
      play('created');
      setSaved(true);
      setText('');
      reload();
    } catch (e) {
      play('error');
      setSaveError(friendlyError(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <View style={styles.header}>
        <AppText variant="title">{asset.name}</AppText>
        <AppText color="textMuted">
          {t('odometer.current', {
            km: formatNumber(current, language),
            date: formatDate(asset.car_details!.odometer_updated_at.slice(0, 10), language),
          })}
        </AppText>
      </View>

      {saved ? (
        <Card variant="highlight" accessibilityRole="alert">
          <AppText variant="label" color="onPrimary">
            {t('odometer.saved')}
          </AppText>
        </Card>
      ) : null}

      <TextField
        label={t('odometer.newReading')}
        placeholder={String(current)}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setSaved(false);
        }}
        error={fieldError}
        keyboardType="number-pad"
        maxLength={9}
        autoFocus
        onSubmitEditing={onSave}
      />
      {saveError ? <AppText color="danger">{saveError}</AppText> : null}
      <Button title={t('common.save')} onPress={onSave} loading={saving} />
      <Button title={t('common.back')} variant="ghost" onPress={() => router.back()} />

      {mileageTasks.length > 0 ? (
        <>
          <AppText variant="heading" style={styles.section}>
            {t('odometer.mileageTasks')}
          </AppText>
          {mileageTasks.map((task) => (
            <Card key={task.id}>
              <AppText variant="label">{localized(task.template, 'title', language)}</AppText>
              <Badge label={t(`tasks.status.${task.status}`)} tone={STATUS_TONE[task.status]} />
              <AppText variant="caption" color="textMuted">
                {dueText(task, t, language)}
              </AppText>
            </Card>
          ))}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs },
  section: { marginTop: spacing.sm },
});
