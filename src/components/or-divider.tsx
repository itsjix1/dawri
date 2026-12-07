import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { AppText } from './app-text';

/** ───── or ───── between two ways of doing the same thing. */
export function OrDivider() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const line = [styles.line, { backgroundColor: colors.border }];
  return (
    <View style={styles.row}>
      <View style={line} />
      <AppText variant="caption" color="textMuted">
        {t('auth.or')}
      </AppText>
      <View style={line} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth * 2 },
});
