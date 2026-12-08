import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { getAsset, updateAsset } from '@/features/assets/api';
import { AssetForm } from '@/features/assets/asset-form';
import {
  formFromAsset,
  toAssetInput,
  validateAssetForm,
  type AssetFormErrors,
  type AssetFormState,
} from '@/features/assets/form';
import type { Asset } from '@/features/assets/types';
import { syncTasksForAsset } from '@/features/maintenance/api';
import { parts, todayISO } from '@/features/maintenance/dates';
import { friendlyError } from '@/lib/errors';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';
import { spacing } from '@/theme';

export default function EditAssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(`asset-edit:${id}`, () => getAsset(id));
  return (
    <Screen edges={['bottom']}>
      {/* `key` restarts the form if the asset is reloaded. */}
      <QueryBoundary query={query}>{(asset) => <EditForm key={asset.updated_at} asset={asset} />}</QueryBoundary>
    </Screen>
  );
}

function EditForm({ asset }: { asset: Asset }) {
  const { t } = useTranslation();
  const { play } = useFeedback();
  const [form, setForm] = useState<AssetFormState>(() => formFromAsset(asset));
  const [errors, setErrors] = useState<AssetFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const onSave = async () => {
    const found = validateAssetForm(asset.type, form, parts(todayISO()).year);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    setSaveError(null);
    try {
      const input = toAssetInput(asset.type, form, t('assets.defaultHomeName'));
      await updateAsset(asset, input);
      // Add/remove tasks if the details changed what applies (e.g. RO filter added).
      const updated: Asset =
        input.type === 'home'
          ? { ...asset, name: input.name, home_details: { asset_id: asset.id, ...input.details } }
          : {
              ...asset,
              name: input.name,
              car_details: { ...asset.car_details!, ...input.details },
            };
      await syncTasksForAsset(updated);
      router.back();
    } catch (e) {
      play('error');
      setSaveError(friendlyError(e, t));
      setSaving(false);
    }
  };

  return (
    <>
      <AssetForm
        type={asset.type}
        form={form}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        errors={errors}
      />
      {asset.type === 'home' ? (
        <AppText variant="caption" color="textMuted">
          {t('assets.editHint')}
        </AppText>
      ) : null}
      {saveError ? (
        <AppText color="danger" style={styles.center}>
          {saveError}
        </AppText>
      ) : null}
      <View style={styles.actions}>
        <Button title={t('common.save')} onPress={onSave} loading={saving} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  actions: { marginTop: spacing.sm },
  center: { textAlign: 'center' },
});
