import { Redirect, router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { getAdminCounts } from '@/features/admin/api';
import { ListRow } from '@/components/list-row';
import { formatNumber } from '@/lib/format';
import { useLiveReload } from '@/lib/use-live-reload';
import { useQuery } from '@/lib/use-query';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';

/** Admins only: the areas they manage, with live counts. */
export default function AdminScreen() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const query = useQuery('admin:counts', getAdminCounts);
  useLiveReload(isAdmin ? [{ table: 'bookings' }, { table: 'technician_applications' }, { table: 'area_requests' }] : null, query.reload);

  if (profile && !isAdmin) return <Redirect href="/" />;

  const n = (value: number) => formatNumber(value, language);
  const go = (href: Href) => () => router.push(href);

  return (
    <Screen edges={[]} onRefresh={query.reload}>
      <AppText color="textMuted">{t('admin.intro')}</AppText>
      <QueryBoundary query={query}>
        {(counts) => (
          <>
            <ListRow
              icon="calendar"
              title={t('admin.bookings.title')}
              subtitle={t('admin.bookings.subtitle', { open: n(counts.open) })}
              badges={
                counts.unassigned > 0 ? (
                  <Badge label={t('admin.bookings.unassigned', { n: n(counts.unassigned) })} tone="secondary" />
                ) : null
              }
              onPress={go('/admin/bookings')}
            />
            <ListRow
              icon="person-add"
              title={t('admin.applications.title')}
              subtitle={t('admin.applications.subtitle')}
              badges={
                counts.applications > 0 ? (
                  <Badge label={t('admin.applications.pending', { n: n(counts.applications) })} tone="secondary" />
                ) : null
              }
              onPress={go('/admin/applications')}
            />
            <ListRow
              icon="people"
              title={t('admin.technicians.title')}
              subtitle={t('admin.technicians.subtitle')}
              badges={
                counts.unverified > 0 ? (
                  <Badge label={t('admin.technicians.unverified', { n: n(counts.unverified) })} tone="secondary" />
                ) : null
              }
              onPress={go('/admin/technicians')}
            />
            <ListRow
              icon="location"
              title={t('admin.areaRequests.title')}
              subtitle={t('admin.areaRequests.subtitle')}
              badges={
                counts.areaRequests > 0 ? (
                  <Badge label={t('admin.areaRequests.waiting', { n: n(counts.areaRequests) })} tone="secondary" />
                ) : null
              }
              onPress={go('/admin/area-requests')}
            />
            <ListRow
              icon="pricetags"
              title={t('admin.services.title')}
              subtitle={t('admin.services.subtitle', { n: n(counts.services) })}
              onPress={go('/admin/services')}
            />
            <ListRow
              icon="construct"
              title={t('admin.templates.title')}
              subtitle={t('admin.templates.subtitle')}
              onPress={go('/admin/templates')}
            />
          </>
        )}
      </QueryBoundary>
    </Screen>
  );
}
