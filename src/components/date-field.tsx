import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { addDays, parts, todayISO, type ISODate } from '@/features/maintenance/dates';
import { formatDate } from '@/lib/format';
import { useLanguage } from '@/providers/language-provider';
import { spacing } from '@/theme';

import { AppText } from './app-text';
import { ChoiceChips } from './choice-chips';

type Props = {
  label: string;
  value: ISODate;
  onChange: (date: ISODate) => void;
  /** Latest allowed date (default: no limit). */
  maxDate?: ISODate;
  /** Earliest allowed date (default: no limit). */
  minDate?: ISODate;
  error?: string | null;
};

function toDate(iso: ISODate): Date {
  const { year, month, day } = parts(iso);
  return new Date(year, month - 1, day);
}

/** "Today / Yesterday / Pick a date" for past dates, with the system date picker. */
export function DateField({ label, value, onChange, maxDate, minDate, error }: Props) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [showPicker, setShowPicker] = useState(false);
  const today = todayISO();
  const yesterday = addDays(today, -1);
  const choice = value === today ? 'today' : value === yesterday ? 'yesterday' : 'other';

  const onPick = (event: DateTimePickerEvent, picked?: Date) => {
    // Android shows a dialog: hide it after any answer. iOS shows the picker inline.
    if (Platform.OS === 'android') setShowPicker(false);
    if (event.type === 'set' && picked) onChange(todayISO(picked));
  };

  return (
    <View style={styles.container}>
      <AppText variant="label" color="textMuted">
        {label}
      </AppText>
      <ChoiceChips
        accessibilityLabel={label}
        options={[
          { value: 'today', label: t('dateField.today') },
          { value: 'yesterday', label: t('dateField.yesterday') },
          { value: 'other', label: choice === 'other' ? formatDate(value, language) : t('dateField.pick') },
        ]}
        value={choice}
        onChange={(next) => {
          if (next === 'today') onChange(today);
          else if (next === 'yesterday') onChange(yesterday);
          else setShowPicker(true);
        }}
      />
      {showPicker ? (
        <DateTimePicker
          value={toDate(value)}
          mode="date"
          maximumDate={maxDate ? toDate(maxDate) : undefined}
          minimumDate={minDate ? toDate(minDate) : undefined}
          onChange={onPick}
        />
      ) : null}
      {error ? <AppText color="danger">{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
});
