import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { LANGUAGES, type Language } from '@/i18n';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { useOnboarding } from '@/providers/onboarding-provider';
import { radius, spacing, useTheme } from '@/theme';

type Slide = { icon: keyof typeof Ionicons.glyphMap; key: 'what' | 'reminders' | 'booking' };

const SLIDES: Slide[] = [
  { icon: 'shield-checkmark', key: 'what' },
  { icon: 'notifications', key: 'reminders' },
  { icon: 'construct', key: 'booking' },
];

/** First launch: choose a language, then 3 short slides (Skip any time), then Home as a guest. */
export default function OnboardingScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { language } = useLanguage();
  const { finishOnboarding } = useOnboarding();
  const { profile, updateProfile } = useAuth();
  // -1 = the language step, 0..2 = the slides
  const [step, setStep] = useState(-1);

  const finish = () => {
    // The guest account was created in the background: save the chosen language on it too.
    if (profile && profile.preferred_language !== language) {
      updateProfile({ preferred_language: language }).catch(() => {
        // Not important enough to block the user; Settings can change it later.
      });
    }
    finishOnboarding();
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
      {step >= 0 ? (
        <View style={styles.top}>
          <Pressable accessibilityRole="button" onPress={finish} hitSlop={12} style={styles.skip}>
            <AppText variant="label" color="textMuted">
              {t('onboarding.skip')}
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {step === -1 ? <LanguageStep onNext={() => setStep(0)} /> : <SlideView slide={SLIDES[step]} />}

      {step >= 0 ? (
        <View style={styles.bottom}>
          <Dots count={SLIDES.length} active={step} />
          {step < SLIDES.length - 1 ? (
            <Button title={t('common.next')} onPress={() => setStep(step + 1)} />
          ) : (
            <Button title={t('onboarding.start')} onPress={finish} />
          )}
          <Button title={t('common.back')} variant="ghost" onPress={() => setStep(step - 1)} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function LanguageStep({ onNext }: { onNext: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { language, setLanguage } = useLanguage();
  const choose = (lang: Language) => setLanguage(lang);
  return (
    <View style={styles.center}>
      <View style={[styles.iconCircle, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name="language" size={44} color={colors.accentText} />
      </View>
      <AppText variant="display" style={styles.centerText}>
        {t('appName')}
      </AppText>
      <AppText variant="heading" style={styles.centerText}>
        {/* In both languages, so anyone can read it before choosing. */}
        {t('onboarding.chooseLanguage', { lng: 'ar' })} · {t('onboarding.chooseLanguage', { lng: 'en' })}
      </AppText>
      <View style={styles.languages} accessibilityRole="radiogroup">
        {LANGUAGES.map((lang) => {
          const selected = lang === language;
          return (
            <Pressable
              key={lang}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => choose(lang)}
              style={[
                styles.language,
                {
                  backgroundColor: selected ? colors.primary : colors.surface,
                  borderColor: selected ? colors.primary : colors.border,
                },
              ]}>
              <AppText variant="heading" color={selected ? 'onPrimary' : 'text'}>
                {t(`languages.${lang}`, { lng: lang })}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.full}>
        <Button title={t('common.next')} onPress={onNext} />
      </View>
    </View>
  );
}

function SlideView({ slide }: { slide: Slide }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <View style={[styles.iconCircle, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name={slide.icon} size={44} color={colors.accentText} />
      </View>
      <AppText variant="title" style={styles.centerText}>
        {t(`onboarding.slides.${slide.key}.title`)}
      </AppText>
      <AppText color="textMuted" style={styles.centerText}>
        {t(`onboarding.slides.${slide.key}.body`)}
      </AppText>
    </View>
  );
}

function Dots({ count, active }: { count: number; active: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View
      style={styles.dots}
      accessible
      accessibilityLabel={t('onboarding.progress', { step: active + 1, total: count })}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[
            styles.dot,
            { backgroundColor: i === active ? colors.primary : colors.border },
            i === active && styles.dotActive,
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: spacing.lg },
  top: { flexDirection: 'row', justifyContent: 'flex-end' },
  skip: { padding: spacing.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  centerText: { textAlign: 'center' },
  iconCircle: { width: 96, height: 96, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  languages: { flexDirection: 'row', gap: spacing.md, marginVertical: spacing.md },
  language: {
    minWidth: 130,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 2,
    paddingHorizontal: spacing.md,
  },
  full: { alignSelf: 'stretch' },
  bottom: { gap: spacing.sm },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  dotActive: { width: 24 },
});
