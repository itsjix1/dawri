import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Screen } from '@/components/screen';
import { spacing } from '@/theme';

export const LEGAL_SECTIONS = {
  privacy: ['collect', 'use', 'share', 'storage', 'device', 'rights', 'children', 'changes'],
  terms: ['service', 'accounts', 'bookings', 'prices', 'technicians', 'advice', 'liability', 'changes'],
} as const;

/** A simple text page (privacy policy or terms), all text from the translation files. */
export function LegalPage({ doc }: { doc: keyof typeof LEGAL_SECTIONS }) {
  const { t } = useTranslation();
  return (
    <Screen edges={['bottom']}>
      <AppText variant="caption" color="textMuted">
        {t('legal.updated')}
      </AppText>
      <AppText>{t(`legal.${doc}.intro`)}</AppText>
      {LEGAL_SECTIONS[doc].map((section) => (
        <View key={section} style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            {t(`legal.${doc}.sections.${section}.title`)}
          </AppText>
          <AppText color="textMuted">{t(`legal.${doc}.sections.${section}.body`)}</AppText>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
});
