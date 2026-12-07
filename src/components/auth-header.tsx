import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';

import { AppText } from './app-text';
import { LanguageToggle } from './language-toggle';

/** Language switch, app name, tagline and screen title for sign-in / sign-up. */
export function AuthHeader({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <LanguageToggle />
      <View style={styles.brand}>
        <AppText variant="display" color="accentText" style={styles.center}>
          {t('appName')}
        </AppText>
        <AppText color="textMuted" style={styles.center}>
          {t('tagline')}
        </AppText>
      </View>
      <AppText variant="title">{title}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, marginBottom: spacing.sm },
  brand: { gap: spacing.xs, marginTop: spacing.md, alignItems: 'center' },
  center: { textAlign: 'center' },
});
