import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { addLog } from '@/features/history/api';
import { emptyLogForm, validateLogForm, type LogFormErrors, type LogFormState } from '@/features/history/form';
import { LogFields } from '@/features/history/log-fields';
import { friendlyError } from '@/lib/errors';
import { useFeedback } from '@/providers/feedback-provider';
import { spacing } from '@/theme';

import type { TaskWithContext } from './api';
import { todayISO } from './dates';

type Props = {
  task: TaskWithContext;
  onCancel: () => void;
  onDone: () => void;
};

/**
 * "When did you do it?", the km (cars), and optionally the cost, who did it and notes.
 * Saving creates a history record and moves the task's next due date/km forward.
 */
export function MarkDoneForm({ task, onCancel, onDone }: Props) {
  const { t } = useTranslation();
  const { play } = useFeedback();
  const today = todayISO();
  const isCar = task.asset.type === 'car';
  const kmRequired = task.template.trigger === 'mileage';

  const [form, setForm] = useState<LogFormState>(() =>
    emptyLogForm(today, task.asset.car_details?.odometer_km ?? null),
  );
  const [errors, setErrors] = useState<LogFormErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    const result = validateLogForm(form, { needsTitle: false, isCar, kmRequired, today });
    setErrors(result.errors);
    if (!result.input) return;
    setSaveError(null);
    setSaving(true);
    try {
      await addLog(task.asset.id, task, result.input);
      play('success');
      onDone();
    } catch (e) {
      play('error');
      setSaveError(friendlyError(e, t));
      setSaving(false);
    }
  };

  return (
    <Card>
      <AppText variant="heading">{t('tasks.markDone.title')}</AppText>
      <LogFields
        form={form}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        errors={errors}
        today={today}
        showTitle={false}
        showKm={isCar}
        kmRequired={kmRequired}
      />
      {saveError ? <AppText color="danger">{saveError}</AppText> : null}
      <View style={styles.actions}>
        <Button title={t('tasks.markDone.save')} onPress={onSave} loading={saving} />
        <Button title={t('common.cancel')} variant="ghost" onPress={onCancel} disabled={saving} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
