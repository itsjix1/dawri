import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FormError } from '@/components/form-error';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { getApplication, reviewApplication } from '@/features/applications/api';
import { ApplicationSummary } from '@/features/applications/application-summary';
import { applicationErrorMessage } from '@/features/applications/errors';
import type { TechnicianApplication } from '@/features/applications/types';
import { checkReason } from '@/features/admin/forms';
import { devErrorDetail } from '@/lib/errors';
import { logHandled } from '@/lib/log';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';

/** Admin: approve (→ verified technician) or reject (with a reason) one application. */
export default function AdminApplicationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(`admin:application:${id}`, () => getApplication(id));
  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <QueryBoundary query={query}>{(app) => <Review app={app} />}</QueryBoundary>
    </Screen>
  );
}

function Review({ app }: { app: TechnicianApplication }) {
  const { t } = useTranslation();
  const { play } = useFeedback();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<{ message: string; detail?: string } | null>(null);
  const pending = app.status === 'pending';

  const decide = async (approve: boolean) => {
    // A rejection always needs a reason: the applicant sees it.
    const reasonError = approve ? null : checkReason(note);
    if (reasonError) return setError({ message: t(reasonError) });
    setBusy(approve ? 'approve' : 'reject');
    setError(null);
    try {
      await reviewApplication(app.id, approve, note.trim() || null);
      play(approve ? 'success' : 'created');
      router.back();
    } catch (e) {
      play('error');
      logHandled('review_technician_application failed', e);
      setError({ message: applicationErrorMessage(e, t), detail: devErrorDetail(e) });
      setBusy(null);
    }
  };

  const onApprove = () =>
    Alert.alert(t('admin.applications.approveTitle'), t('admin.applications.approveMessage', { name: app.full_name }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('admin.applications.approve'), onPress: () => void decide(true) },
    ]);

  return (
    <>
      <Card>
        <Badge label={t(`apply.status.${app.status}`)} tone={pending ? 'secondary' : 'neutral'} />
        <AppText variant="title">{app.full_name}</AppText>
        <ApplicationSummary application={app} />
        {app.admin_note ? <AppText color="textMuted">{t('apply.adminReason', { note: app.admin_note })}</AppText> : null}
      </Card>
      {pending ? (
        <>
          <AppText color="textMuted">{t('admin.applications.approveHint')}</AppText>
          <TextField
            label={t('admin.applications.note')}
            placeholder={t('admin.applications.notePlaceholder')}
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={300}
          />
          <FormError message={error?.message ?? null} detail={error?.detail} />
          <Button title={t('admin.applications.approve')} onPress={onApprove} loading={busy === 'approve'} disabled={!!busy} />
          <Button
            title={t('admin.applications.reject')}
            variant="danger"
            onPress={() => void decide(false)}
            loading={busy === 'reject'}
            disabled={!!busy}
          />
        </>
      ) : null}
    </>
  );
}
