import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { listMyBookings } from '@/features/bookings/api';
import { BookingCard } from '@/features/bookings/booking-card';
import { isOpen } from '@/features/bookings/rules';
import { useLiveReload } from '@/lib/use-live-reload';
import { useQuery } from '@/lib/use-query';
import { useAuth } from '@/providers/auth-provider';
import { spacing } from '@/theme';

/** "My bookings": open ones first, then past ones. Updates live. */
export default function BookingsScreen() {
  const { t } = useTranslation();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? '';
  const query = useQuery(`bookings:${userId}`, () => listMyBookings(userId));
  useLiveReload(userId && !isGuest ? [{ table: 'bookings', filter: `customer_id=eq.${userId}` }] : null, query.reload);

  if (isGuest) {
    return (
      <Screen edges={[]}>
        <EmptyState
          icon="person-add"
          title={t('bookings.guest.title')}
          message={t('bookings.guest.message')}
          actionTitle={t('guest.createAccount')}
          onAction={() => router.push('/account/create')}
        />
      </Screen>
    );
  }

  return (
    <Screen edges={[]} onRefresh={query.reload}>
      <QueryBoundary query={query}>
        {(bookings) => {
          if (bookings.length === 0) {
            return (
              <EmptyState
                icon="construct"
                title={t('bookings.empty.title')}
                message={t('bookings.empty.message')}
                actionTitle={t('bookings.empty.action')}
                onAction={() => router.push('/')}
              />
            );
          }
          const open = bookings.filter((b) => isOpen(b.status));
          const past = bookings.filter((b) => !isOpen(b.status));
          return (
            <>
              {open.length > 0 ? (
                <AppText variant="heading">{t('bookings.sections.open')}</AppText>
              ) : null}
              {open.map((b) => (
                <BookingCard key={b.id} booking={b} />
              ))}
              {past.length > 0 ? (
                <AppText variant="heading" style={styles.section}>
                  {t('bookings.sections.past')}
                </AppText>
              ) : null}
              {past.map((b) => (
                <BookingCard key={b.id} booking={b} />
              ))}
            </>
          );
        }}
      </QueryBoundary>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.md },
});
