import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { MultiChips } from '@/components/multi-chips';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { TextField } from '@/components/text-field';
import { getService, listAllTemplates, saveService } from '@/features/admin/api';
import { adminErrorMessage } from '@/features/admin/errors';
import { checkServiceForm, serviceFormFrom, type ServiceForm } from '@/features/admin/forms';
import type { AdminService } from '@/features/admin/types';
import { localized } from '@/features/maintenance/display';
import type { PricingType } from '@/features/bookings/types';
import type { AssetType, MaintenanceTemplate } from '@/features/maintenance/types';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';

/** Add (id = "new") or edit a service: texts, fixed price, duration, covered tasks, on/off. */
export default function AdminServiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const query = useQuery(`admin:service:${id}`, async () => ({
    service: isNew ? null : await getService(id),
    templates: await listAllTemplates(),
  }));
  return (
    <Screen edges={['bottom']}>
      <QueryBoundary query={query}>
        {({ service, templates }) => <ServiceEditor service={service} templates={templates} />}
      </QueryBoundary>
    </Screen>
  );
}

function ServiceEditor({ service, templates }: { service: AdminService | null; templates: MaintenanceTemplate[] }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { play } = useFeedback();
  const [form, setForm] = useState<ServiceForm>(serviceFormFrom(service));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const set = <K extends keyof ServiceForm>(key: K, value: ServiceForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const err = (key: string) => (errors[key] ? t(errors[key]!) : null);

  const onSave = async () => {
    const checked = checkServiceForm(form);
    setErrors(checked.errors);
    if (!checked.values) return;
    setSaving(true);
    setSaveError(null);
    try {
      await saveService(service?.id ?? null, checked.values);
      play('success');
      router.back();
    } catch (e) {
      play('error');
      setSaveError(adminErrorMessage(e, t));
      setSaving(false);
    }
  };

  const typeTemplates = templates.filter((tpl) => tpl.asset_type === form.assetType);

  return (
    <>
      {service ? null : (
        <SegmentedControl<AssetType>
          options={[
            { value: 'home', label: t('assets.type.home') },
            { value: 'car', label: t('assets.type.car') },
          ]}
          value={form.assetType}
          onChange={(assetType) => setForm((f) => ({ ...f, assetType, templateIds: [] }))}
        />
      )}
      <TextField
        label={t('admin.services.code')}
        value={form.code}
        onChangeText={(v) => set('code', v)}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!service}
        error={err('code')}
        placeholder="sofa_clean"
      />
      <TextField label={t('admin.fields.titleAr')} value={form.titleAr} onChangeText={(v) => set('titleAr', v)} error={err('titleAr')} />
      <TextField label={t('admin.fields.titleEn')} value={form.titleEn} onChangeText={(v) => set('titleEn', v)} error={err('titleEn')} />
      <TextField
        label={t('admin.fields.descriptionAr')}
        value={form.descriptionAr}
        onChangeText={(v) => set('descriptionAr', v)}
        error={err('descriptionAr')}
        multiline
        maxLength={500}
      />
      <TextField
        label={t('admin.fields.descriptionEn')}
        value={form.descriptionEn}
        onChangeText={(v) => set('descriptionEn', v)}
        error={err('descriptionEn')}
        multiline
        maxLength={500}
      />
      <AppText variant="label" color="textMuted">
        {t('admin.services.pricingType')}
      </AppText>
      <SegmentedControl<PricingType>
        options={[
          { value: 'fixed', label: t('admin.services.pricing.fixed') },
          { value: 'estimated', label: t('admin.services.pricing.estimated') },
        ]}
        value={form.pricingType}
        onChange={(v) => set('pricingType', v)}
      />
      <AppText variant="caption" color="textMuted">
        {t(`admin.services.pricingHint.${form.pricingType}`)}
      </AppText>
      <TextField
        label={form.pricingType === 'estimated' ? t('admin.services.priceMin') : t('admin.services.price')}
        value={form.priceText}
        onChangeText={(v) => set('priceText', v)}
        keyboardType="number-pad"
        error={err('price')}
      />
      {form.pricingType === 'estimated' ? (
        <TextField
          label={t('admin.services.priceMax')}
          value={form.priceMaxText}
          onChangeText={(v) => set('priceMaxText', v)}
          keyboardType="number-pad"
          error={err('priceMax')}
        />
      ) : null}
      {form.assetType === 'home' ? (
        <SwitchRow
          label={t('admin.services.perUnit')}
          hint={t('admin.services.perUnitHint')}
          value={form.perUnit}
          onChange={(v) => set('perUnit', v)}
        />
      ) : null}
      <TextField
        label={t('admin.services.duration')}
        value={form.durationText}
        onChangeText={(v) => set('durationText', v)}
        keyboardType="number-pad"
        error={err('duration')}
      />
      <TextField
        label={t('admin.fields.sortOrder')}
        value={form.sortText}
        onChangeText={(v) => set('sortText', v)}
        keyboardType="number-pad"
        error={err('sort')}
      />
      <AppText variant="label" color="textMuted">
        {t('admin.services.covers')}
      </AppText>
      <MultiChips
        accessibilityLabel={t('admin.services.covers')}
        options={typeTemplates.map((tpl) => ({ value: tpl.id, label: localized(tpl, 'title', language) }))}
        values={form.templateIds}
        onChange={(v) => set('templateIds', v)}
      />
      <SwitchRow
        label={t('admin.active')}
        hint={t('admin.services.activeHint')}
        value={form.isActive}
        onChange={(v) => set('isActive', v)}
      />
      <AppText variant="caption" color="textMuted">
        {t('admin.services.priceNote')}
      </AppText>
      {saveError ? (
        <AppText color="danger" accessibilityRole="alert">
          {saveError}
        </AppText>
      ) : null}
      <Button title={t('common.save')} onPress={onSave} loading={saving} />
    </>
  );
}
