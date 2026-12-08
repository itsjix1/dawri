import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { MultiChips } from '@/components/multi-chips';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { SwitchRow } from '@/components/switch-row';
import { TextField } from '@/components/text-field';
import { getTechnician, removeTechnician, updateTechnician } from '@/features/admin/api';
import { adminErrorMessage } from '@/features/admin/errors';
import { checkTechnicianForm, technicianFormFrom, type TechnicianForm } from '@/features/admin/forms';
import type { AdminTechnician } from '@/features/admin/types';
import { CITY_CODES } from '@/features/bookings/cities';
import type { AssetType } from '@/features/maintenance/types';
import { formatNumber } from '@/lib/format';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';

/** Verify / activate a technician and set where and what they work on. */
export default function AdminTechnicianScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(`admin:technician:${id}`, () => getTechnician(id));
  return (
    <Screen edges={['bottom']}>
      <QueryBoundary query={query}>{(tech) => <TechnicianEditor tech={tech} />}</QueryBoundary>
    </Screen>
  );
}

function TechnicianEditor({ tech }: { tech: AdminTechnician }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { play } = useFeedback();
  const [form, setForm] = useState<TechnicianForm>(technicianFormFrom(tech));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const set = <K extends keyof TechnicianForm>(key: K, value: TechnicianForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const err = (key: string) => (errors[key] ? t(errors[key]!) : null);

  const onSave = async () => {
    const checked = checkTechnicianForm(form);
    setErrors(checked.errors);
    if (!checked.values) return;
    setBusy('save');
    setSaveError(null);
    try {
      await updateTechnician(tech.id, checked.values);
      play('success');
      router.back();
    } catch (e) {
      play('error');
      setSaveError(adminErrorMessage(e, t));
      setBusy(null);
    }
  };

  const onRemove = () =>
    Alert.alert(t('admin.technicians.removeTitle'), t('admin.technicians.removeMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('admin.technicians.remove'),
        style: 'destructive',
        onPress: async () => {
          setBusy('remove');
          try {
            await removeTechnician(tech.id);
            router.back();
          } catch (e) {
            setSaveError(adminErrorMessage(e, t));
            setBusy(null);
          }
        },
      },
    ]);

  return (
    <>
      <Card>
        <AppText variant="title">{tech.full_name || t('admin.technicians.noName')}</AppText>
        <AppText color="textMuted">
          {t('admin.technicians.stats', {
            jobs: formatNumber(tech.open_jobs, language),
            rating: tech.rating_avg ? formatNumber(tech.rating_avg, language) : '–',
            n: formatNumber(tech.rating_count, language),
          })}
        </AppText>
      </Card>
      <SwitchRow
        label={t('admin.technicians.verified')}
        hint={t('admin.technicians.verifiedHint')}
        value={form.isVerified}
        onChange={(v) => set('isVerified', v)}
      />
      <SwitchRow
        label={t('admin.active')}
        hint={t('admin.technicians.activeHint')}
        value={form.isActive}
        onChange={(v) => set('isActive', v)}
      />
      <TextField label={t('profile.fullName')} value={form.fullName} onChangeText={(v) => set('fullName', v)} error={err('fullName')} />
      <TextField
        label={t('profile.phone')}
        value={form.phone}
        onChangeText={(v) => set('phone', v)}
        keyboardType="phone-pad"
        error={err('phone')}
      />
      <AppText variant="label" color="textMuted">
        {t('admin.technicians.specialties')}
      </AppText>
      <MultiChips<AssetType>
        accessibilityLabel={t('admin.technicians.specialties')}
        options={[
          { value: 'home', label: t('assets.type.home') },
          { value: 'car', label: t('assets.type.car') },
        ]}
        values={form.specialties}
        onChange={(v) => set('specialties', v)}
      />
      {err('specialties') ? <AppText color="danger">{err('specialties')}</AppText> : null}
      <AppText variant="label" color="textMuted">
        {t('admin.technicians.cities')}
      </AppText>
      <MultiChips<string>
        accessibilityLabel={t('admin.technicians.cities')}
        options={CITY_CODES.map((c) => ({ value: c, label: t(`cities.${c}`) }))}
        values={form.cities}
        onChange={(v) => set('cities', v)}
      />
      {err('cities') ? <AppText color="danger">{err('cities')}</AppText> : null}
      <TextField
        label={t('admin.technicians.areas')}
        placeholder={t('admin.technicians.areasPlaceholder')}
        value={form.areasText}
        onChangeText={(v) => set('areasText', v)}
        error={err('areas')}
        multiline
      />
      {saveError ? (
        <AppText color="danger" accessibilityRole="alert">
          {saveError}
        </AppText>
      ) : null}
      <Button title={t('common.save')} onPress={onSave} loading={busy === 'save'} disabled={!!busy} />
      <Button
        title={t('admin.technicians.remove')}
        variant="danger"
        onPress={onRemove}
        loading={busy === 'remove'}
        disabled={!!busy}
      />
    </>
  );
}
