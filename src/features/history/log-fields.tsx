import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ChoiceChips } from '@/components/choice-chips';
import { DateField } from '@/components/date-field';
import { TextField } from '@/components/text-field';
import { spacing } from '@/theme';

import type { LogFormErrors, LogFormState } from './form';
import { PERFORMED_BY } from './types';

type Props = {
  form: LogFormState;
  onChange: (patch: Partial<LogFormState>) => void;
  errors: LogFormErrors;
  today: string;
  /** Unplanned repair: ask for a title. */
  showTitle: boolean;
  /** Cars: ask for the odometer reading. */
  showKm: boolean;
  kmRequired: boolean;
};

/** The fields of a history record: (title), date, (km), cost, done by, notes. */
export function LogFields({ form, onChange, errors, today, showTitle, showKm, kmRequired }: Props) {
  const { t } = useTranslation();
  const err = (key?: string) => (key ? t(key) : null);
  return (
    <View style={styles.container}>
      {showTitle ? (
        <TextField
          label={t('history.form.title')}
          placeholder={t('history.form.titlePlaceholder')}
          value={form.title}
          onChangeText={(title) => onChange({ title })}
          error={err(errors.title)}
          maxLength={120}
        />
      ) : null}
      <DateField
        label={t('history.form.date')}
        value={form.date}
        onChange={(date) => onChange({ date })}
        maxDate={today}
        error={err(errors.date)}
      />
      {showKm ? (
        <TextField
          label={kmRequired ? t('history.form.km') : t('history.form.kmOptional')}
          value={form.kmText}
          onChangeText={(kmText) => onChange({ kmText })}
          error={err(errors.km)}
          keyboardType="number-pad"
          maxLength={9}
        />
      ) : null}
      <TextField
        label={t('history.form.cost')}
        placeholder={t('history.form.costPlaceholder')}
        value={form.costText}
        onChangeText={(costText) => onChange({ costText })}
        error={err(errors.cost)}
        keyboardType="number-pad"
        maxLength={13}
      />
      <View style={styles.group}>
        <AppText variant="label" color="textMuted">
          {t('history.form.performedBy')}
        </AppText>
        <ChoiceChips
          accessibilityLabel={t('history.form.performedBy')}
          options={PERFORMED_BY.map((by) => ({ value: by, label: t(`history.by.${by}`) }))}
          value={form.performedBy}
          onChange={(performedBy) => onChange({ performedBy })}
        />
      </View>
      <TextField
        label={t('history.form.notes')}
        placeholder={t('history.form.notesPlaceholder')}
        value={form.notes}
        onChangeText={(notes) => onChange({ notes })}
        error={err(errors.notes)}
        multiline
        maxLength={1000}
        style={styles.notes}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  group: { gap: spacing.sm },
  notes: { minHeight: 88, textAlignVertical: 'top' },
});
