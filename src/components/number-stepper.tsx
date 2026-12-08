import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { radius, spacing, useTheme } from '@/theme';

import { AppText } from './app-text';
import { IconButton } from './icon-button';

type Props = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
};

/** "AC units:  [−]  3  [+]": a small whole number without typing. */
export function NumberStepper({ label, value, onChange, min = 0, max = 99 }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { backgroundColor: colors.surface }]}>
      <AppText variant="label" style={styles.label}>
        {label}
      </AppText>
      <IconButton
        icon="remove"
        accessibilityLabel={t('common.decrease')}
        disabled={value <= min}
        style={value <= min && styles.disabled}
        onPress={() => onChange(Math.max(min, value - 1))}
      />
      <AppText
        variant="heading"
        style={styles.value}
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${label}: ${value}`}>
        {value}
      </AppText>
      <IconButton
        icon="add"
        variant="primary"
        accessibilityLabel={t('common.increase')}
        disabled={value >= max}
        style={value >= max && styles.disabled}
        onPress={() => onChange(Math.min(max, value + 1))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  label: { flex: 1 },
  value: { minWidth: 36, textAlign: 'center' },
  disabled: { opacity: 0.4 },
});
