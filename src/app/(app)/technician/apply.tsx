import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChips } from '@/components/choice-chips';
import { FormError } from '@/components/form-error';
import { MultiChips } from '@/components/multi-chips';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { applyAsTechnician, getMyLatestApplication } from '@/features/applications/api';
import { ApplicationSummary } from '@/features/applications/application-summary';
import { applicationErrorMessage } from '@/features/applications/errors';
import { checkApplicationForm, emptyApplicationForm, type ApplicationErrors, type ApplicationForm } from '@/features/applications/form';
import type { TechnicianApplication } from '@/features/applications/types';
import { CITY_CODES, cityFromText } from '@/features/bookings/cities';
import type { AssetType } from '@/features/maintenance/types';
import { devErrorDetail } from '@/lib/errors';
import { logHandled } from '@/lib/log';
import { useLiveReload } from '@/lib/use-live-reload';
import { useQuery } from '@/lib/use-query';
import { useAuth } from '@/providers/auth-provider';
import { useFeedback } from '@/providers/feedback-provider';

/** "Join as a technician": the form, or the status of the last application. */
export default function ApplyScreen() {
  const { t } = useTranslation();
  const { session, isGuest, profile, refreshProfile } = useAuth();
  const uid = session?.user.id ?? '';
  const query = useQuery(`apply:${uid}`, () => getMyLatestApplication(uid));
  // Live: the screen updates as soon as the admin decides.
  useLiveReload(uid && !isGuest ? [{ table: 'technician_applications', filter: `user_id=eq.${uid}` }] : null, query.reload);

  const approved = query.data?.status === 'approved';
  // Approved while the app still has the old role: load the new one (switches the tabs).
  useEffect(() => {
    if (approved && profile?.role === 'customer') {
      refreshProfile().catch((e) => logHandled('Could not refresh profile', e));
    }
  }, [approved, profile?.role, refreshProfile]);

  if (isGuest) {
    return (
      <Screen edges={['bottom']}>
        <Card variant="highlight">
          <AppText variant="heading" color="onPrimary">
            {t('apply.guestTitle')}
          </AppText>
          <AppText color="onPrimary">{t('apply.guestMessage')}</AppText>
          <Button title={t('guest.createAccount')} variant="ghost" onPress={() => router.push('/account/create')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <QueryBoundary query={query}>
        {(latest) =>
          profile?.role === 'technician' ? (
            <Card>
              <AppText variant="heading">{t('apply.approvedTitle')}</AppText>
              <AppText color="textMuted">{t('apply.approvedMessage')}</AppText>
              {latest?.admin_note ? <AppText>{latest.admin_note}</AppText> : null}
              <Button title={t('apply.openJobs')} onPress={() => router.replace('/jobs')} />
            </Card>
          ) : profile?.role === 'admin' ? (
            <AppText color="textMuted">{t('apply.adminNote')}</AppText>
          ) : latest?.status === 'pending' ? (
            <StatusCard application={latest} />
          ) : (
            <>
              {latest?.status === 'rejected' ? <StatusCard application={latest} /> : null}
              <ApplyForm onSent={query.reload} />
            </>
          )
        }
      </QueryBoundary>
    </Screen>
  );
}

function StatusCard({ application }: { application: TechnicianApplication }) {
  const { t } = useTranslation();
  const pending = application.status === 'pending';
  return (
    <Card>
      <Badge label={t(`apply.status.${application.status}`)} tone={pending ? 'primary' : 'neutral'} />
      <AppText variant="heading">{pending ? t('apply.pendingTitle') : t('apply.rejectedTitle')}</AppText>
      <AppText color="textMuted">{pending ? t('apply.pendingMessage') : t('apply.rejectedMessage')}</AppText>
      {application.admin_note ? (
        <AppText>{t('apply.adminReason', { note: application.admin_note })}</AppText>
      ) : null}
      <ApplicationSummary application={application} />
    </Card>
  );
}

function ApplyForm({ onSent }: { onSent: () => void }) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { play } = useFeedback();
  const [form, setForm] = useState<ApplicationForm>(() =>
    emptyApplicationForm({
      fullName: profile?.full_name,
      phone: profile?.phone,
      city: profile?.city ? cityFromText(profile.city) : null,
    }),
  );
  const [errors, setErrors] = useState<ApplicationErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ message: string; detail?: string } | null>(null);
  const set = <K extends keyof ApplicationForm>(key: K, value: ApplicationForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const err = (key: keyof ApplicationErrors) => (errors[key] ? t(errors[key]!) : null);

  const onSubmit = async () => {
    const checked = checkApplicationForm(form);
    setErrors(checked.errors);
    if (!checked.values) return;
    setSaving(true);
    setSaveError(null);
    try {
      await applyAsTechnician(checked.values);
      play('created');
      onSent();
    } catch (e) {
      play('error');
      logHandled('apply_as_technician failed', e);
      setSaveError({ message: applicationErrorMessage(e, t), detail: devErrorDetail(e) });
      setSaving(false);
    }
  };

  return (
    <>
      <AppText color="textMuted">{t('apply.intro')}</AppText>
      <TextField label={t('profile.fullName')} value={form.fullName} onChangeText={(v) => set('fullName', v)} error={err('fullName')} maxLength={100} />
      <TextField
        label={t('profile.phone')}
        placeholder={t('profile.phonePlaceholder')}
        value={form.phone}
        onChangeText={(v) => set('phone', v)}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        error={err('phone')}
        maxLength={20}
      />
      <AppText variant="label" color="textMuted">
        {t('apply.specialties')}
      </AppText>
      <MultiChips<AssetType>
        accessibilityLabel={t('apply.specialties')}
        options={[
          { value: 'home', label: t('assets.type.home') },
          { value: 'car', label: t('assets.type.car') },
        ]}
        values={form.specialties}
        onChange={(v) => set('specialties', v)}
      />
      {err('specialties') ? <AppText color="danger">{err('specialties')}</AppText> : null}
      <AppText variant="label" color="textMuted">
        {t('bookings.new.city')}
      </AppText>
      <ChoiceChips<string>
        accessibilityLabel={t('bookings.new.city')}
        options={CITY_CODES.map((c) => ({ value: c, label: t(`cities.${c}`) }))}
        value={form.city ?? ''}
        onChange={(v) => set('city', v)}
      />
      {err('city') ? <AppText color="danger">{err('city')}</AppText> : null}
      <TextField
        label={t('apply.areas')}
        placeholder={t('admin.technicians.areasPlaceholder')}
        value={form.areasText}
        onChangeText={(v) => set('areasText', v)}
        error={err('areas')}
        multiline
      />
      <TextField
        label={t('apply.years')}
        value={form.yearsText}
        onChangeText={(v) => set('yearsText', v)}
        keyboardType="number-pad"
        error={err('years')}
        maxLength={2}
      />
      <TextField
        label={t('apply.experience')}
        placeholder={t('apply.experiencePlaceholder')}
        value={form.experience}
        onChangeText={(v) => set('experience', v)}
        error={err('experience')}
        multiline
        maxLength={1000}
      />
      <FormError message={saveError?.message ?? null} detail={saveError?.detail} />
      <Button title={t('apply.submit')} onPress={onSubmit} loading={saving} />
    </>
  );
}
