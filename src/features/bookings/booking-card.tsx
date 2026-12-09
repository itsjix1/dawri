import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { ASSET_ICON } from '@/features/assets/display';
import { formatDate } from '@/lib/format';
import { useLanguage } from '@/providers/language-provider';
import { radius, spacing, useTheme } from '@/theme';

import { BOOKING_TONE, formatPrice, serviceTitle } from './display';
import { bookingPriceView } from './rules';
import type { Booking } from './types';

/** A booking in a list. `forTechnician` shows the area instead of the price. */
export function BookingCard({ booking, forTechnician = false }: { booking: Booking; forTechnician?: boolean }) {
  const { t } = useTranslation();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/booking/[id]', params: { id: booking.id } })}
      style={({ pressed }) => [styles.card, { backgroundColor: colors.surface }, pressed && styles.pressed]}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name={ASSET_ICON[booking.asset_type]} size={20} color={colors.accentText} />
      </View>
      <View style={styles.text}>
        <AppText variant="label">{serviceTitle(booking.service, language)}</AppText>
        <AppText variant="caption" color="textMuted">
          {[
            formatDate(booking.scheduled_date, language),
            t(`bookings.slots.${booking.time_slot}`),
            forTechnician ? `${t(`cities.${booking.city}`)} · ${booking.area}` : booking.asset_label,
          ].join(' · ')}
        </AppText>
        <View style={styles.row}>
          <Badge label={t(`bookings.status.${booking.status}`)} tone={BOOKING_TONE[booking.status]} />
          <AppText variant="caption" color="accentText">
            {formatPrice(bookingPriceView(booking), t, language)}
          </AppText>
        </View>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md },
  pressed: { opacity: 0.8 },
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
});
