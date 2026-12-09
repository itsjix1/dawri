import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { useLanguage } from '@/providers/language-provider';
import { radius, spacing, useTheme } from '@/theme';

import type { BookingEvent, BookingEventType } from './types';

const ICONS: Record<BookingEventType, keyof typeof Ionicons.glyphMap> = {
  created: 'create',
  assigned: 'person-add',
  rejected: 'close',
  accepted: 'checkmark',
  on_the_way: 'car',
  done: 'checkmark-done',
  cancelled: 'ban',
  quoted: 'pricetag',
  quote_approved: 'thumbs-up',
  quote_rejected: 'thumbs-down',
};

function formatTime(iso: string, language: string): string {
  try {
    return new Date(iso).toLocaleString(language === 'ar' ? 'ar-IQ' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/** The booking's history, oldest first, as a vertical line of steps. */
export function BookingTimeline({ events }: { events: BookingEvent[] }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors } = useTheme();
  return (
    <View accessibilityRole="list">
      {events.map((event, index) => {
        const last = index === events.length - 1;
        return (
          <View key={event.id} style={styles.item} accessible accessibilityLabel={t(`bookings.events.${event.event}`)}>
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: last ? colors.primary : colors.surfaceMuted }]}>
                <Ionicons name={ICONS[event.event]} size={14} color={last ? colors.onPrimary : colors.textMuted} />
              </View>
              {!last ? <View style={[styles.line, { backgroundColor: colors.border }]} /> : null}
            </View>
            <View style={styles.text}>
              <AppText variant="label" color={last ? 'text' : 'textMuted'}>
                {t(`bookings.events.${event.event}`)}
              </AppText>
              <AppText variant="caption" color="textMuted">
                {formatTime(event.created_at, language)}
              </AppText>
              {event.note ? <AppText variant="caption">{event.note}</AppText> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: 28 },
  dot: { width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flex: 1, minHeight: spacing.md },
  text: { flex: 1, gap: spacing.xxs, paddingBottom: spacing.md },
});
