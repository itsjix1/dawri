import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { StarRating } from '@/components/star-rating';
import { AdminBookingActions } from '@/features/admin/admin-booking-actions';
import { getBooking, rejectBooking, setBookingStatus } from '@/features/bookings/api';
import { BookingTimeline } from '@/features/bookings/booking-timeline';
import { BOOKING_TONE, formatPrice, serviceTitle } from '@/features/bookings/display';
import { QuoteCard } from '@/features/bookings/quote-card';
import { RatingCard } from '@/features/bookings/rating-card';
import {
  bookingErrorKey,
  bookingPriceView,
  canCustomerCancel,
  isOpen,
  needsQuoteApproval,
  technicianNextStatus,
} from '@/features/bookings/rules';
import type { Booking, BookingStatus } from '@/features/bookings/types';
import { formatIQD } from '@/features/history/display';
import { friendlyError } from '@/lib/errors';
import { formatDate, formatNumber } from '@/lib/format';
import { useLiveReload } from '@/lib/use-live-reload';
import { useQuery } from '@/lib/use-query';
import { useAuth } from '@/providers/auth-provider';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing, useTheme } from '@/theme';

/** One booking: details, the other side's contact, actions for this viewer, live timeline. */
export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(`booking:${id}`, () => getBooking(id));
  // Live: any change to this booking or a new timeline event reloads the screen.
  useLiveReload(
    id
      ? [
          { table: 'bookings', filter: `id=eq.${id}` },
          { table: 'booking_events', filter: `booking_id=eq.${id}` },
          { table: 'ratings', filter: `booking_id=eq.${id}` },
        ]
      : null,
    query.reload,
  );
  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <QueryBoundary query={query}>
        {(booking) => <BookingDetail booking={booking} reload={query.reload} />}
      </QueryBoundary>
    </Screen>
  );
}

function BookingDetail({ booking, reload }: { booking: Booking; reload: () => void }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { session, profile } = useAuth();
  const { play } = useFeedback();
  const [busy, setBusy] = useState<string | null>(null);

  const uid = session?.user.id;
  // Who is looking decides the actions. An admin who is neither side manages the booking.
  const viewer =
    booking.technician_id === uid
      ? 'technician'
      : booking.customer_id !== uid && profile?.role === 'admin'
        ? 'admin'
        : 'customer';
  // Admins see the customer's contact, like the technician.
  const seesCustomer = viewer !== 'customer';
  const next = viewer === 'technician' ? technicianNextStatus(booking.status) : null;

  const run = async (action: string, job: () => Promise<void>, after?: () => void) => {
    setBusy(action);
    try {
      await job();
      after?.();
      reload();
    } catch (e) {
      play('error');
      const key = bookingErrorKey(e);
      Alert.alert(t('common.error'), key ? t(key) : friendlyError(e, t));
      reload(); // the status may have changed meanwhile
    } finally {
      setBusy(null);
    }
  };

  const confirm = (title: string, message: string, confirmText: string, onYes: () => void) =>
    Alert.alert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: confirmText, style: 'destructive', onPress: onYes },
    ]);

  const onCancel = () =>
    confirm(t('bookings.cancel.title'), t('bookings.cancel.message'), t('bookings.cancel.confirm'), () =>
      run('cancel', () => setBookingStatus(booking.id, 'cancelled')),
    );

  const onReject = () =>
    confirm(t('jobs.reject.title'), t('jobs.reject.message'), t('jobs.reject.confirm'), () =>
      run('reject', () => rejectBooking(booking.id), () => router.back()),
    );

  const onAdvance = (status: BookingStatus) => {
    const go = () =>
      run(status, () => setBookingStatus(booking.id, status), () => play(status === 'done' ? 'success' : 'created'));
    if (status === 'done') {
      confirm(
        t('jobs.done.title'),
        t('jobs.done.message', { price: formatIQD(booking.final_price_iqd ?? booking.price_iqd, t, language) }),
        t('jobs.done.confirm'),
        go,
      );
    } else {
      go();
    }
  };

  const otherName = seesCustomer ? booking.customer_name : booking.technician_name;
  const otherPhone = seesCustomer ? booking.phone : booking.technician_phone;
  const showContact = seesCustomer || ['accepted', 'on_the_way', 'done'].includes(booking.status);

  return (
    <>
      <Card>
        <AppText variant="title">{serviceTitle(booking.service, language)}</AppText>
        <View style={styles.row}>
          <Badge label={t(`bookings.status.${booking.status}`)} tone={BOOKING_TONE[booking.status]} />
          <AppText variant="heading" color="accentText">
            {formatPrice(bookingPriceView(booking), t, language)}
          </AppText>
        </View>
        <AppText color="textMuted">{t(`bookings.statusHint.${viewer === 'technician' ? 'technician' : 'customer'}.${booking.status}`)}</AppText>
      </Card>

      <Card>
        <InfoRow icon={booking.asset_type === 'car' ? 'car-sport' : 'home'} text={booking.asset_label} />
        <InfoRow
          icon="calendar"
          text={`${formatDate(booking.scheduled_date, language)} · ${t(`bookings.slotsLong.${booking.time_slot}`)}`}
        />
        <InfoRow icon="location" text={`${t(`cities.${booking.city}`)} · ${booking.area}`} />
        <AppText color="textMuted">{booking.address}</AppText>
        {booking.notes ? <InfoRow icon="chatbox-ellipses" text={booking.notes} /> : null}
      </Card>

      {showContact && otherName ? (
        <Card>
          <AppText variant="label" color="textMuted">
            {seesCustomer ? t('jobs.customer') : t('bookings.technician')}
          </AppText>
          <View style={styles.row}>
            <AppText variant="heading" style={styles.flex}>
              {otherName}
            </AppText>
            {otherPhone ? (
              <IconButton
                icon="call"
                variant="primary"
                accessibilityLabel={t('bookings.call', { name: otherName })}
                onPress={() => void Linking.openURL(`tel:${otherPhone.replace(/\s/g, '')}`)}
              />
            ) : null}
          </View>
          {otherPhone ? <AppText color="textMuted">{otherPhone}</AppText> : null}
          {viewer === 'customer' && booking.technician?.rating_avg ? (
            <View style={styles.row}>
              <StarRating value={booking.technician.rating_avg} size={16} />
              <AppText variant="caption" color="textMuted">
                {t('ratings.summary', {
                  avg: formatNumber(booking.technician.rating_avg, language),
                  n: formatNumber(booking.technician.rating_count, language),
                })}
              </AppText>
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* Rate the technician once the job is done (customers only). */}
      {viewer === 'customer' && booking.status === 'done' && booking.technician_name ? (
        <RatingCard
          bookingId={booking.id}
          technicianName={booking.technician_name}
          rating={booking.rating ?? null}
          onRated={reload}
        />
      ) : null}
      {viewer === 'technician' && booking.rating ? (
        <Card>
          <AppText variant="label" color="textMuted">
            {t('ratings.customerRating')}
          </AppText>
          <StarRating value={booking.rating.stars} size={22} />
          {booking.rating.comment ? <AppText>{booking.rating.comment}</AppText> : null}
        </Card>
      ) : null}

      {viewer === 'admin' ? (
        <Card>
          <AppText variant="label" color="textMuted">
            {t('bookings.technician')}
          </AppText>
          <AppText variant="heading">{booking.technician_name ?? t('admin.bookings.noTechnician')}</AppText>
          {booking.technician_phone ? <AppText color="textMuted">{booking.technician_phone}</AppText> : null}
        </Card>
      ) : null}
      {viewer === 'admin' && isOpen(booking.status) ? <AdminBookingActions booking={booking} onDone={reload} /> : null}

      <QuoteCard booking={booking} viewer={viewer} onChanged={reload} />

      {/* Actions for this viewer. The database checks every change again. */}
      {viewer === 'technician' && booking.status === 'assigned' ? (
        <>
          <Button title={t('jobs.actions.accepted')} onPress={() => onAdvance('accepted')} loading={busy === 'accepted'} disabled={!!busy} />
          <Button title={t('jobs.actions.reject')} variant="danger" onPress={onReject} loading={busy === 'reject'} disabled={!!busy} />
        </>
      ) : next === 'done' && needsQuoteApproval(booking) ? (
        // Estimated job: the customer must approve the final price before the work.
        <AppText color="textMuted" style={styles.center}>
          {t('quotes.finishAfterApproval')}
        </AppText>
      ) : next ? (
        <Button title={t(`jobs.actions.${next}`)} onPress={() => onAdvance(next)} loading={busy === next} disabled={!!busy} />
      ) : null}
      {viewer === 'customer' && canCustomerCancel(booking.status) ? (
        <Button title={t('bookings.cancel.button')} variant="danger" onPress={onCancel} loading={busy === 'cancel'} />
      ) : null}

      <AppText variant="heading" style={styles.section}>
        {t('bookings.timeline')}
      </AppText>
      <BookingTimeline events={booking.events ?? []} />
    </>
  );
}

function InfoRow({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={18} color={colors.accentText} />
      <AppText style={styles.flex}>{text}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  section: { marginTop: spacing.sm },
});
