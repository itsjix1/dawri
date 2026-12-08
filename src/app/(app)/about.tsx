import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { radius, spacing } from '@/theme';

const appIcon = require('@/assets/images/icon.png');

/** App name, version and links to the privacy policy and terms. */
export default function AboutScreen() {
  const { t } = useTranslation();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  return (
    <Screen edges={['bottom']}>
      <View style={styles.header}>
        <Image source={appIcon} style={styles.icon} accessibilityIgnoresInvertColors accessible={false} />
        <AppText variant="title">{t('appName')}</AppText>
        <AppText color="textMuted" style={styles.center}>
          {t('tagline')}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {t('about.version', { version })}
        </AppText>
      </View>
      <AppText>{t('about.body')}</AppText>
      <ListRow icon="lock-closed" title={t('legal.privacy.title')} onPress={() => router.push('/legal/privacy')} />
      <ListRow icon="document-text" title={t('legal.terms.title')} onPress={() => router.push('/legal/terms')} />
      <AppText variant="caption" color="textMuted" style={styles.center}>
        {t('about.madeIn')}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: spacing.xs, marginVertical: spacing.md },
  icon: { width: 88, height: 88, borderRadius: radius.lg },
  center: { textAlign: 'center' },
});
