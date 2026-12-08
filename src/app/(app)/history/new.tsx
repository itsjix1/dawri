import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ChoiceChips } from '@/components/choice-chips';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { getAsset } from '@/features/assets/api';
import type { Asset } from '@/features/assets/types';
import { addLog } from '@/features/history/api';
import { emptyLogForm, validateLogForm, type LogFormErrors, type LogFormState } from '@/features/history/form';
import { LogFields } from '@/features/history/log-fields';
import { listTasks, type TaskWithContext } from '@/features/maintenance/api';
import { todayISO } from '@/features/maintenance/dates';
import { localized } from '@/features/maintenance/display';
import { friendlyError } from '@/lib/errors';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing } from '@/theme';

const OTHER = 'other';

/** "Add record": a planned task done earlier, or an unplanned repair (with cost). */
export default function NewLogScreen() {
  const { assetId, taskId } = useLocalSearchParams<{ assetId: string; taskId?: string }>();
  const query = useQuery(`log-new:${assetId}`, async () => {
    const [asset, tasks] = await Promise.all([getAsset(assetId), listTasks(assetId)]);
    return { asset, tasks };
  });
  return (
    <Screen edges={['bottom']}>
      <QueryBoundary query={query}>
        {({ asset, tasks }) => <NewLogForm asset={asset} tasks={tasks} initialTaskId={taskId} />}
      </QueryBoundary>
    </Screen>
  );
}

function NewLogForm({
  asset,
  tasks,
  initialTaskId,
}: {
  asset: Asset;
  tasks: TaskWithContext[];
  initialTaskId?: string;
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { play } = useFeedback();
  const today = todayISO();
  const [forTask, setForTask] = useState<string>(
    initialTaskId && tasks.some((task) => task.id === initialTaskId) ? initialTaskId : OTHER,
  );
  const [form, setForm] = useState<LogFormState>(() =>
    emptyLogForm(today, asset.car_details?.odometer_km ?? null),
  );
  const [errors, setErrors] = useState<LogFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const task = tasks.find((x) => x.id === forTask) ?? null;
  const isCar = asset.type === 'car';
  const kmRequired = task?.template.trigger === 'mileage';

  const onSave = async () => {
    const result = validateLogForm(form, { needsTitle: !task, isCar, kmRequired, today });
    setErrors(result.errors);
    if (!result.input) return;
    setSaving(true);
    setSaveError(null);
    try {
      await addLog(asset.id, task, task ? { ...result.input, title: null } : result.input);
      play('success');
      router.back();
    } catch (e) {
      play('error');
      setSaveError(friendlyError(e, t));
      setSaving(false);
    }
  };

  return (
    <>
      <AppText variant="title">{asset.name}</AppText>
      <View style={styles.group}>
        <AppText variant="label" color="textMuted">
          {t('history.new.forWhat')}
        </AppText>
        <ChoiceChips
          accessibilityLabel={t('history.new.forWhat')}
          options={[
            ...tasks.map((x) => ({ value: x.id, label: localized(x.template, 'title', language) })),
            { value: OTHER, label: t('history.new.other') },
          ]}
          value={forTask}
          onChange={setForTask}
        />
        {task ? (
          <AppText variant="caption" color="textMuted">
            {t('history.new.taskHint')}
          </AppText>
        ) : null}
      </View>
      <LogFields
        form={form}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        errors={errors}
        today={today}
        showTitle={!task}
        showKm={isCar}
        kmRequired={kmRequired}
      />
      {saveError ? (
        <AppText color="danger" style={styles.center}>
          {saveError}
        </AppText>
      ) : null}
      <Button title={t('common.save')} onPress={onSave} loading={saving} />
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  center: { textAlign: 'center' },
});
