import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChips } from '@/components/choice-chips';
import { TextField } from '@/components/text-field';
import { MAX_ODOMETER_KM, parseWholeNumber } from '@/features/assets/form';
import { friendlyError } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing } from '@/theme';

import { completeTask, type TaskWithContext } from './api';
import { addDays, parts, todayISO, type ISODate } from './dates';

type DateChoice = 'today' | 'yesterday' | 'other';

type Props = {
  task: TaskWithContext;
  onCancel: () => void;
  onDone: () => void;
};

/** "When did you do it?" (and "at what km?" for cars), then saves and moves the schedule forward. */
export function MarkDoneForm({ task, onCancel, onDone }: Props) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { play } = useFeedback();
  const today = todayISO();
  const odometer = task.asset.car_details?.odometer_km ?? null;
  const isCar = task.asset.type === 'car';
  const kmRequired = task.template.trigger === 'mileage';

  const [choice, setChoice] = useState<DateChoice>('today');
  const [otherDate, setOtherDate] = useState<ISODate>(addDays(today, -2));
  const [showPicker, setShowPicker] = useState(false);
  const [kmText, setKmText] = useState(odometer !== null ? String(odometer) : '');
  const [kmError, setKmError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const doneDate =
    choice === 'today' ? today : choice === 'yesterday' ? addDays(today, -1) : otherDate;

  const onPickDate = (event: DateTimePickerEvent, picked?: Date) => {
    // Android shows a dialog: hide it after any answer. iOS shows the picker inline.
    if (Platform.OS === 'android') setShowPicker(false);
    if (event.type === 'set' && picked) setOtherDate(todayISO(picked));
  };

  const onSave = async () => {
    let km: number | null = null;
    if (isCar) {
      const trimmed = kmText.trim();
      km = trimmed ? parseWholeNumber(trimmed) : null;
      if ((trimmed && km === null) || (km !== null && km > MAX_ODOMETER_KM) || (kmRequired && km === null)) {
        setKmError(t('tasks.markDone.kmInvalid'));
        return;
      }
    }
    setKmError(null);
    setSaveError(null);
    setSaving(true);
    try {
      await completeTask(task, { date: doneDate, km });
      play('success');
      onDone();
    } catch (e) {
      play('error');
      setSaveError(friendlyError(e, t));
      setSaving(false);
    }
  };

  const { year, month, day } = parts(otherDate);

  return (
    <Card>
      <AppText variant="heading">{t('tasks.markDone.title')}</AppText>

      <AppText variant="label" color="textMuted">
        {t('tasks.markDone.when')}
      </AppText>
      <ChoiceChips
        accessibilityLabel={t('tasks.markDone.when')}
        options={[
          { value: 'today', label: t('tasks.markDone.today') },
          { value: 'yesterday', label: t('tasks.markDone.yesterday') },
          {
            value: 'other',
            label: choice === 'other' ? formatDate(otherDate, language) : t('tasks.markDone.pickDate'),
          },
        ]}
        value={choice}
        onChange={(value) => {
          setChoice(value);
          if (value === 'other') setShowPicker(true);
        }}
      />
      {showPicker ? (
        <DateTimePicker
          value={new Date(year, month - 1, day)}
          mode="date"
          maximumDate={new Date()}
          onChange={onPickDate}
        />
      ) : null}

      {isCar ? (
        <TextField
          label={kmRequired ? t('tasks.markDone.km') : t('tasks.markDone.kmOptional')}
          value={kmText}
          onChangeText={setKmText}
          error={kmError}
          keyboardType="number-pad"
          maxLength={9}
        />
      ) : null}

      {saveError ? <AppText color="danger">{saveError}</AppText> : null}

      <View style={styles.actions}>
        <Button title={t('tasks.markDone.save')} onPress={onSave} loading={saving} />
        <Button title={t('common.cancel')} variant="ghost" onPress={onCancel} disabled={saving} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
