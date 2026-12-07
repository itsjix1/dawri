import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';

import { AppText } from './app-text';
import { LanguageToggle } from './language-toggle';

/**
 * Language switch, logo, app name, tagline and screen title for sign-in / sign-up.
 * The logo image is only the round symbol (transparent): the name and tagline are
 * real text so they are translated and readable in both themes.
 */
export function AuthHeader({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <LanguageToggle />
      <View style={styles.brand}>
        <Image
          source={require('@/assets/images/logo-mark.png')}
          style={styles.logo}
          contentFit="contain"
          accessible={false}
        />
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
  brand: { gap: spacing.xs, marginTop: spacing.sm, alignItems: 'center' },
  logo: { width: 112, height: 112, marginBottom: spacing.sm },
  center: { textAlign: 'center' },
});
