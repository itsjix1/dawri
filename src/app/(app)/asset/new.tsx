import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChips } from '@/components/choice-chips';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { createAsset } from '@/features/assets/api';
import { AssetForm } from '@/features/assets/asset-form';
import {
  EMPTY_FORM,
  homeFeaturesFromForm,
  parseWholeNumber,
  toAssetInput,
  validateAssetForm,
  type AssetFormErrors,
  type AssetFormState,
} from '@/features/assets/form';
import { listTemplates } from '@/features/maintenance/api';
import { parts, todayISO } from '@/features/maintenance/dates';
import { localized } from '@/features/maintenance/display';
import {
  applicableTemplates,
  buildInitialTasks,
  LAST_DONE_ANSWERS,
  type LastDoneAnswer,
} from '@/features/maintenance/generate';
import type { AssetType, MaintenanceTemplate } from '@/features/maintenance/types';
import { errorDetail, friendlyError } from '@/lib/errors';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';
import { useReminders } from '@/providers/reminders-provider';
import { useLanguage } from '@/providers/language-provider';
import { radius, shadow, spacing, useTheme } from '@/theme';

type Step = 1 | 2 | 3;

export default function NewAssetScreen() {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>(1);
  const [type, setType] = useState<AssetType | null>(null);
  const [form, setForm] = useState<AssetFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<AssetFormErrors>({});

  const onPickType = (picked: AssetType) => {
    setType(picked);
    setStep(2);
  };

  const onDetailsNext = () => {
    if (!type) return;
    const found = validateAssetForm(type, form, parts(todayISO()).year);
    setErrors(found);
    if (Object.keys(found).length === 0) setStep(3);
  };

  return (
    <Screen edges={['bottom']}>
      <StepDots step={step} />

      {step === 1 || !type ? (
        <>
          <AppText variant="title">{t('assets.new.typeTitle')}</AppText>
          <TypeCard type="home" onPress={() => onPickType('home')} />
          <TypeCard type="car" onPress={() => onPickType('car')} />
        </>
      ) : step === 2 ? (
        <>
          <AppText variant="title">{t(`assets.new.detailsTitle.${type}`)}</AppText>
          <AssetForm
            type={type}
            form={form}
            onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
            errors={errors}
          />
          <View style={styles.actions}>
            <Button title={t('common.next')} onPress={onDetailsNext} />
            <Button title={t('common.back')} variant="ghost" onPress={() => setStep(1)} />
          </View>
        </>
      ) : (
        <HistoryStep type={type} form={form} onBack={() => setStep(2)} />
      )}
    </Screen>
  );
}

/** Step 3: "When did you last…?" for the key tasks, then save. */
function HistoryStep({ type, form, onBack }: { type: AssetType; form: AssetFormState; onBack: () => void }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { play } = useFeedback();
  const { askAfterFirstAsset } = useReminders();
  const templates = useQuery(`templates:${type}`, () => listTemplates(type));
  const [answers, setAnswers] = useState<Record<string, LastDoneAnswer>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);

  const save = async (applicable: MaintenanceTemplate[]) => {
    setSaving(true);
    setSaveError(null);
    try {
      const input = toAssetInput(type, form, t('assets.defaultHomeName'));
      const odometerKm = type === 'car' ? parseWholeNumber(form.odometerKm) : null;
      const tasks = buildInitialTasks(applicable, answers, todayISO(), odometerKm);
      const id = await createAsset(input, tasks);
      play('created');
      // First asset: explain reminders and ask for permission (only ever once).
      askAfterFirstAsset();
      // Replace the add flow with the new asset, so "back" returns to the list.
      router.replace({ pathname: '/asset/[id]', params: { id } });
    } catch (e) {
      play('error');
      setSaveError(e);
      setSaving(false);
    }
  };

  return (
    <QueryBoundary query={templates}>
      {(all) => {
        const home = type === 'home' ? homeFeaturesFromForm(form) : null;
        const applicable = applicableTemplates(all, type, home);
        const askable = applicable.filter((tpl) => tpl.ask_last_done);
        return (
          <>
            <AppText variant="title">{t('assets.new.historyTitle')}</AppText>
            <AppText color="textMuted">{t('assets.new.historyHint')}</AppText>

            {askable.map((tpl) => (
              <Card key={tpl.id}>
                <AppText variant="label">{localized(tpl, 'title', language)}</AppText>
                <ChoiceChips
                  accessibilityLabel={localized(tpl, 'title', language)}
                  options={LAST_DONE_ANSWERS.map((value) => ({ value, label: t(`assets.lastDone.${value}`) }))}
                  value={answers[tpl.id] ?? null}
                  onChange={(value) => setAnswers((a) => ({ ...a, [tpl.id]: value }))}
                />
              </Card>
            ))}

            <AppText variant="caption" color="textMuted">
              {t('assets.new.taskCount', { n: applicable.length })}
            </AppText>

            {saveError ? (
              <AppText color="danger" style={styles.center}>
                {friendlyError(saveError, t)}
                {errorDetail(saveError) ? `\n${errorDetail(saveError)}` : ''}
              </AppText>
            ) : null}

            <View style={styles.actions}>
              <Button title={t('assets.new.save')} onPress={() => save(applicable)} loading={saving} />
              <Button title={t('common.back')} variant="ghost" onPress={onBack} disabled={saving} />
            </View>
          </>
        );
      }}
    </QueryBoundary>
  );
}

function TypeCard({ type, onPress }: { type: AssetType; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.typeCard,
        { backgroundColor: colors.surface },
        shadow(colors),
        pressed && styles.pressed,
      ]}>
      <View style={[styles.typeIcon, { backgroundColor: colors.primary }]}>
        <Ionicons name={type === 'home' ? 'home' : 'car-sport'} size={30} color={colors.onPrimary} />
      </View>
      <View style={styles.typeText}>
        <AppText variant="heading">{t(`assets.type.${type}`)}</AppText>
        <AppText color="textMuted">{t(`assets.new.typeHint.${type}`)}</AppText>
      </View>
    </Pressable>
  );
}

function StepDots({ step }: { step: Step }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.dotsRow} accessible accessibilityLabel={t('assets.new.step', { step, total: 3 })}>
      {[1, 2, 3].map((n) => (
        <View
          key={n}
          style={[styles.dot, { backgroundColor: n <= step ? colors.primary : colors.surfaceMuted }]}
        />
      ))}
      <AppText variant="caption" color="textMuted">
        {t('assets.new.step', { step, total: 3 })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  center: { textAlign: 'center' },
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
  },
  typeIcon: {
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeText: { flex: 1, gap: spacing.xs },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 28, height: 8, borderRadius: radius.pill },
});
