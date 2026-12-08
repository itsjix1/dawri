import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ChoiceChips } from '@/components/choice-chips';
import { NumberStepper } from '@/components/number-stepper';
import { SwitchRow } from '@/components/switch-row';
import { TextField } from '@/components/text-field';
import type { AssetType } from '@/features/maintenance/types';
import { spacing } from '@/theme';

import type { AssetFormErrors, AssetFormState } from './form';
import { WATER_HEATER_TYPES } from './types';

type Props = {
  type: AssetType;
  form: AssetFormState;
  onChange: (patch: Partial<AssetFormState>) => void;
  /** Translation keys from validateAssetForm(). */
  errors: AssetFormErrors;
};

/** The details of a home or a car. Used when adding and when editing an asset. */
export function AssetForm({ type, form, onChange, errors }: Props) {
  const { t } = useTranslation();
  const err = (key: keyof AssetFormErrors) => (errors[key] ? t(errors[key]) : null);

  if (type === 'home') {
    return (
      <View style={styles.form}>
        <TextField
          label={t('assets.form.name')}
          placeholder={t('assets.defaultHomeName')}
          value={form.name}
          onChangeText={(name) => onChange({ name })}
          maxLength={60}
        />
        <NumberStepper
          label={t('assets.form.acSplitUnits')}
          value={form.acSplitUnits}
          onChange={(acSplitUnits) => onChange({ acSplitUnits })}
          max={30}
        />
        <View style={styles.group}>
          <AppText variant="label" color="textMuted" style={styles.groupLabel}>
            {t('assets.form.waterHeater')}
          </AppText>
          <ChoiceChips
            accessibilityLabel={t('assets.form.waterHeater')}
            options={WATER_HEATER_TYPES.map((value) => ({ value, label: t(`assets.heater.${value}`) }))}
            value={form.waterHeaterType}
            onChange={(waterHeaterType) => onChange({ waterHeaterType })}
          />
        </View>
        <SwitchRow
          label={t('assets.form.hasWaterTank')}
          hint={t('assets.form.hasWaterTankHint')}
          value={form.hasWaterTank}
          onChange={(hasWaterTank) => onChange({ hasWaterTank })}
        />
        <SwitchRow
          label={t('assets.form.hasRoFilter')}
          hint={t('assets.form.hasRoFilterHint')}
          value={form.hasRoFilter}
          onChange={(hasRoFilter) => onChange({ hasRoFilter })}
        />
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <TextField
        label={t('assets.form.make')}
        placeholder={t('assets.form.makePlaceholder')}
        value={form.make}
        onChangeText={(make) => onChange({ make })}
        error={err('make')}
        maxLength={40}
      />
      <TextField
        label={t('assets.form.model')}
        placeholder={t('assets.form.modelPlaceholder')}
        value={form.model}
        onChangeText={(model) => onChange({ model })}
        error={err('model')}
        maxLength={40}
      />
      <TextField
        label={t('assets.form.year')}
        placeholder="2018"
        value={form.year}
        onChangeText={(year) => onChange({ year })}
        error={err('year')}
        keyboardType="number-pad"
        maxLength={4}
      />
      <TextField
        label={t('assets.form.odometer')}
        placeholder="120000"
        value={form.odometerKm}
        onChangeText={(odometerKm) => onChange({ odometerKm })}
        error={err('odometerKm')}
        keyboardType="number-pad"
        maxLength={9}
      />
      <TextField
        label={t('assets.form.nameOptional')}
        placeholder={
          form.make || form.model ? `${form.make} ${form.model}`.trim() : t('assets.form.carNamePlaceholder')
        }
        value={form.name}
        onChangeText={(name) => onChange({ name })}
        maxLength={60}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  group: { gap: spacing.sm },
  groupLabel: { paddingHorizontal: spacing.xs },
});
