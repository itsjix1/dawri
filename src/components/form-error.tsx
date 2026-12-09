import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';

import { AppText } from './app-text';

type Props = {
  /** The friendly, translated message. Nothing is shown when it is null. */
  message: string | null;
  /** The raw error (development builds only, see devErrorDetail). */
  detail?: string;
};

/** A save error under a form: the friendly message, plus the raw error while developing. */
export function FormError({ message, detail }: Props) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={styles.box}>
      <AppText color="danger" style={styles.center}>
        {message}
      </AppText>
      {detail ? (
        <AppText variant="caption" color="textMuted" style={styles.center} selectable>
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs },
  center: { textAlign: 'center' },
});
