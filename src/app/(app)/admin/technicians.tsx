import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { addTechnician, listTechnicians } from '@/features/admin/api';
import { ListRow } from '@/components/list-row';
import { adminErrorMessage } from '@/features/admin/errors';
import { isValidEmail } from '@/features/auth/validation';
import { formatNumber } from '@/lib/format';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';

/** All technicians + "add by email" (the person signs up in the app first). */
export default function AdminTechniciansScreen() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const query = useQuery('admin:technicians', listTechnicians);
  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <AddTechnician onAdded={(id) => router.push({ pathname: '/admin/technician/[id]', params: { id } })} />
      <QueryBoundary query={query}>
        {(technicians) =>
          technicians.length === 0 ? (
            <EmptyState icon="people" title={t('admin.technicians.emptyTitle')} message={t('admin.technicians.emptyMessage')} />
          ) : (
            <>
              {technicians.map((tech) => (
                <ListRow
                  key={tech.id}
                  icon="person"
                  title={tech.full_name || t('admin.technicians.noName')}
                  subtitle={[
                    tech.specialties.map((s) => t(`assets.type.${s}`)).join(' + '),
                    tech.cities.map((c) => t(`cities.${c}`)).join('، '),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  muted={!tech.is_active}
                  badges={
                    <>
                      {!tech.is_verified ? <Badge label={t('admin.technicians.notVerified')} tone="secondary" /> : null}
                      {!tech.is_active ? <Badge label={t('admin.disabled')} tone="neutral" /> : null}
                      {tech.open_jobs > 0 ? (
                        <Badge label={t('admin.technicians.openJobs', { n: formatNumber(tech.open_jobs, language) })} tone="primary" />
                      ) : null}
                      {tech.rating_avg ? (
                        <Badge label={`★ ${formatNumber(tech.rating_avg, language)}`} tone="neutral" />
                      ) : null}
                    </>
                  }
                  onPress={() => router.push({ pathname: '/admin/technician/[id]', params: { id: tech.id } })}
                />
              ))}
            </>
          )
        }
      </QueryBoundary>
    </Screen>
  );
}

function AddTechnician({ onAdded }: { onAdded: (id: string) => void }) {
  const { t } = useTranslation();
  const { play } = useFeedback();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onAdd = async () => {
    if (!isValidEmail(email)) {
      setError(t('auth.errors.emailInvalid'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await addTechnician(email);
      play('created');
      setEmail('');
      onAdded(id);
    } catch (e) {
      play('error');
      setError(adminErrorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <AppText variant="heading">{t('admin.technicians.addTitle')}</AppText>
      <AppText color="textMuted">{t('admin.technicians.addHint')}</AppText>
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        error={error}
      />
      <Button title={t('admin.technicians.add')} variant="secondary" onPress={onAdd} loading={busy} />
    </Card>
  );
}
