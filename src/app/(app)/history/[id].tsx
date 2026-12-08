import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { deleteLog, getLog, updateLog } from '@/features/history/api';
import { logTitle } from '@/features/history/display';
import { logFormFrom, validateLogForm, type LogFormErrors, type LogFormState } from '@/features/history/form';
import { LogFields } from '@/features/history/log-fields';
import type { LogWithContext } from '@/features/history/types';
import { todayISO } from '@/features/maintenance/dates';
import { friendlyError } from '@/lib/errors';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing } from '@/theme';

/** Edit or delete one history record. */
export default function EditLogScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(`log:${id}`, () => getLog(id));
  return (
    <Screen edges={['bottom']}>
      <QueryBoundary query={query}>{(log) => <EditLogForm key={log.id} log={log} />}</QueryBoundary>
    </Screen>
  );
}

function EditLogForm({ log }: { log: LogWithContext }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { play } = useFeedback();
  const today = todayISO();
  const [form, setForm] = useState<LogFormState>(() => logFormFrom(log));
  const [errors, setErrors] = useState<LogFormErrors>({});
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const planned = log.task_id !== null || log.template !== null;
  const isCar = log.asset.type === 'car';
  const kmRequired = log.task_id !== null && log.template?.trigger === 'mileage';

  const onSave = async () => {
    const result = validateLogForm(form, { needsTitle: !planned, isCar, kmRequired, today });
    setErrors(result.errors);
    if (!result.input) return;
    setBusy('save');
    setError(null);
    try {
      await updateLog(log, planned ? { ...result.input, title: null } : result.input);
      router.back();
    } catch (e) {
      play('error');
      setError(friendlyError(e, t));
      setBusy(null);
    }
  };

  const onDelete = () => {
    Alert.alert(t('history.delete.title'), t(planned ? 'history.delete.messageTask' : 'history.delete.message'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('history.delete.confirm'),
        style: 'destructive',
        onPress: async () => {
          setBusy('delete');
          try {
            await deleteLog(log.id);
            router.back();
          } catch (e) {
            play('error');
            setError(friendlyError(e, t));
            setBusy(null);
          }
        },
      },
    ]);
  };

  return (
    <>
      <View style={styles.header}>
        <AppText variant="title">{planned ? logTitle(log, language) : t('history.edit.unplanned')}</AppText>
        <AppText color="textMuted">{log.asset.name}</AppText>
      </View>
      <LogFields
        form={form}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        errors={errors}
        today={today}
        showTitle={!planned}
        showKm={isCar}
        kmRequired={kmRequired}
      />
      {error ? (
        <AppText color="danger" style={styles.center}>
          {error}
        </AppText>
      ) : null}
      <Button title={t('common.save')} onPress={onSave} loading={busy === 'save'} disabled={busy === 'delete'} />
      <Button
        title={t('history.delete.button')}
        variant="danger"
        onPress={onDelete}
        loading={busy === 'delete'}
        disabled={busy === 'save'}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs },
  center: { textAlign: 'center' },
});
