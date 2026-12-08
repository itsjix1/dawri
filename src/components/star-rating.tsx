import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

const STARS = [1, 2, 3, 4, 5];

/**
 * 1–5 stars. With `onChange` the user can tap a star; without it, it only shows the value
 * (halves are rounded to the nearest half star).
 */
export function StarRating({
  value,
  onChange,
  size = 20,
}: {
  value: number;
  onChange?: (stars: number) => void;
  size?: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const icon = (n: number): keyof typeof Ionicons.glyphMap => {
    if (value >= n) return 'star';
    if (value >= n - 0.5) return 'star-half';
    return 'star-outline';
  };

  if (!onChange) {
    return (
      <View
        style={styles.row}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('ratings.starsLabel', { n: value })}>
        {STARS.map((n) => (
          <Ionicons key={n} name={icon(n)} size={size} color={colors.accentText} />
        ))}
      </View>
    );
  }

  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {STARS.map((n) => (
        <Pressable
          key={n}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === n }}
          accessibilityLabel={t('ratings.starsLabel', { n })}
          hitSlop={6}
          onPress={() => onChange(n)}>
          <Ionicons name={value >= n ? 'star' : 'star-outline'} size={size} color={colors.accentText} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xs },
});
