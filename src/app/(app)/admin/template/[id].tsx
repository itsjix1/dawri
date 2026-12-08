import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChips } from '@/components/choice-chips';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { SwitchRow } from '@/components/switch-row';
import { TextField } from '@/components/text-field';
import { getTemplate, updateTemplate } from '@/features/admin/api';
import { adminErrorMessage } from '@/features/admin/errors';
import { checkTemplateForm, templateFormFrom, type TemplateForm } from '@/features/admin/forms';
import type { MaintenanceTemplate } from '@/features/maintenance/types';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';

const MONTHS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const;

/** Edit a template's texts, interval, reminder lead time and cost range. */
export default function AdminTemplateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(`admin:template:${id}`, () => getTemplate(id));
  return (
    <Screen edges={['bottom']}>
      <QueryBoundary query={query}>{(tpl) => <TemplateEditor template={tpl} />}</QueryBoundary>
    </Screen>
  );
}

function TemplateEditor({ template }: { template: MaintenanceTemplate }) {
  const { t } = useTranslation();
  const { play } = useFeedback();
  const [form, setForm] = useState<TemplateForm>(templateFormFrom(template));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const set = <K extends keyof TemplateForm>(key: K, value: TemplateForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const err = (key: string) => (errors[key] ? t(errors[key]!) : null);
  const trigger = template.trigger;

  const onSave = async () => {
    const checked = checkTemplateForm(form, trigger);
    setErrors(checked.errors);
    if (!checked.values) return;
    setSaving(true);
    setSaveError(null);
    try {
      await updateTemplate(template.id, checked.values);
      play('success');
      router.back();
    } catch (e) {
      play('error');
      setSaveError(adminErrorMessage(e, t));
      setSaving(false);
    }
  };

  const text = (key: keyof TemplateForm, label: string, errKey: string, multiline = false) => (
    <TextField
      label={label}
      value={form[key] as string}
      onChangeText={(v) => set(key, v as never)}
      error={err(errKey)}
      multiline={multiline}
      maxLength={multiline ? 600 : 100}
    />
  );
  const number = (key: keyof TemplateForm, label: string, errKey: string) => (
    <TextField
      label={label}
      value={form[key] as string}
      onChangeText={(v) => set(key, v as never)}
      error={err(errKey)}
      keyboardType="number-pad"
    />
  );

  return (
    <>
      <Card>
        <AppText variant="caption" color="textMuted">
          {template.code} · {t(`admin.templates.triggers.${trigger}`)}
        </AppText>
        <AppText color="textMuted">{t('admin.templates.editNote')}</AppText>
      </Card>

      <AppText variant="heading">{t('admin.templates.schedule')}</AppText>
      {trigger === 'time' ? number('intervalDaysText', t('admin.templates.intervalDays'), 'intervalDays') : null}
      {trigger === 'mileage' ? (
        <>
          {number('intervalKmText', t('admin.templates.intervalKm'), 'intervalKm')}
          {number('intervalDaysText', t('admin.templates.intervalDaysOptional'), 'intervalDays')}
          {number('leadKmText', t('admin.templates.leadKm'), 'leadKm')}
        </>
      ) : null}
      {trigger === 'season' ? (
        <>
          <AppText variant="label" color="textMuted">
            {t('admin.templates.seasonMonth')}
          </AppText>
          <ChoiceChips
            accessibilityLabel={t('admin.templates.seasonMonth')}
            options={MONTHS.map((m) => ({ value: m, label: t(`admin.months.${m}`) }))}
            value={form.seasonMonth ? (String(form.seasonMonth) as (typeof MONTHS)[number]) : null}
            onChange={(m) => set('seasonMonth', Number(m))}
          />
          {err('seasonMonth') ? <AppText color="danger">{err('seasonMonth')}</AppText> : null}
        </>
      ) : null}
      {number('leadDaysText', t('admin.templates.leadDays'), 'leadDays')}

      <AppText variant="heading">{t('admin.templates.cost')}</AppText>
      {number('costMinText', t('admin.templates.costMin'), 'costMin')}
      {number('costMaxText', t('admin.templates.costMax'), 'costMax')}

      <AppText variant="heading">{t('admin.templates.texts')}</AppText>
      {text('titleAr', t('admin.fields.titleAr'), 'titleAr')}
      {text('titleEn', t('admin.fields.titleEn'), 'titleEn')}
      {text('descriptionAr', t('admin.fields.descriptionAr'), 'descriptionAr', true)}
      {text('descriptionEn', t('admin.fields.descriptionEn'), 'descriptionEn', true)}
      {text('whyAr', t('admin.fields.whyAr'), 'whyAr', true)}
      {text('whyEn', t('admin.fields.whyEn'), 'whyEn', true)}

      <SwitchRow
        label={t('admin.active')}
        hint={t('admin.templates.activeHint')}
        value={form.isActive}
        onChange={(v) => set('isActive', v)}
      />
      {saveError ? (
        <AppText color="danger" accessibilityRole="alert">
          {saveError}
        </AppText>
      ) : null}
      <Button title={t('common.save')} onPress={onSave} loading={saving} />
    </>
  );
}
