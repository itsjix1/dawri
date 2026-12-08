import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { radius, spacing, useTheme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Card } from './card';

type Props = {
  title: string;
  message: string;
  /** Optional technical detail (the raw error), shown small for debugging. */
  detail?: string;
  onRetry: () => void;
};

/** A card that explains what went wrong and offers a "Retry" button. */
export function ErrorState({ title, message, detail, onRetry }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card accessibilityRole="alert" style={styles.card}>
      <View style={[styles.iconCircle, { backgroundColor: colors.secondary }]}>
        <Ionicons name="alert" size={26} color={colors.onSecondary} />
      </View>
      <AppText variant="heading" style={styles.center}>
        {title}
      </AppText>
      <AppText color="textMuted" style={styles.center}>
        {message}
      </AppText>
      {detail ? (
        <AppText variant="caption" color="textMuted" style={styles.center} selectable>
          {detail}
        </AppText>
      ) : null}
      <Button title={t('common.retry')} onPress={onRetry} style={styles.button} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: spacing.md },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { textAlign: 'center' },
  button: { alignSelf: 'stretch' },
});
