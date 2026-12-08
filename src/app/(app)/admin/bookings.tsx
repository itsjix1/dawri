import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ChoiceChips } from '@/components/choice-chips';
import { EmptyState } from '@/components/empty-state';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { listAllBookings } from '@/features/admin/api';
import type { BookingFilter } from '@/features/admin/types';
import { BookingCard } from '@/features/bookings/booking-card';
import { useLiveReload } from '@/lib/use-live-reload';
import { useQuery } from '@/lib/use-query';

const FILTERS: BookingFilter[] = ['open', 'unassigned', 'assigned', 'accepted', 'on_the_way', 'done', 'cancelled', 'all'];

/** Every booking, filtered by status. Tap one to reassign or cancel it. Live. */
export default function AdminBookingsScreen() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<BookingFilter>('open');
  const query = useQuery(`admin:bookings:${filter}`, () => listAllBookings(filter));
  useLiveReload([{ table: 'bookings' }], query.reload);
  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <ChoiceChips
        accessibilityLabel={t('admin.bookings.filter')}
        options={FILTERS.map((f) => ({ value: f, label: t(`admin.bookings.filters.${f}`) }))}
        value={filter}
        onChange={setFilter}
      />
      <QueryBoundary query={query}>
        {(bookings) =>
          bookings.length === 0 ? (
            <EmptyState icon="calendar" title={t('admin.bookings.emptyTitle')} message={t('admin.bookings.emptyMessage')} />
          ) : (
            <>
              {bookings.map((b) => (
                <BookingCard key={b.id} booking={b} forTechnician />
              ))}
            </>
          )
        }
      </QueryBoundary>
    </Screen>
  );
}
