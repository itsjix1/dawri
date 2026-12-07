import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';

import { AppText } from './app-text';
import { LanguageToggle } from './language-toggle';

/** App name, tagline and language switch shown on the sign-in / sign-up screens. */
export function AuthHeader({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <LanguageToggle />
      <View style={styles.brand}>
        <AppText variant="title" color="primary">
          {t('appName')}
        </AppText>
        <AppText color="textMuted">{t('tagline')}</AppText>
      </View>
      <AppText variant="heading">{title}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, marginBottom: spacing.sm },
  brand: { gap: spacing.xs, marginTop: spacing.lg },
});
