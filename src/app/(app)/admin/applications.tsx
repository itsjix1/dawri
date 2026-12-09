import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/badge';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { listApplications } from '@/features/applications/api';
import type { ApplicationStatus } from '@/features/applications/types';
import { formatDate } from '@/lib/format';
import { useLiveReload } from '@/lib/use-live-reload';
import { useQuery } from '@/lib/use-query';
import { useLanguage } from '@/providers/language-provider';

const FILTERS = ['pending', 'all'] as const;
type Filter = (typeof FILTERS)[number];

/** "Join as a technician" requests: pending ones first, oldest first. */
export default function AdminApplicationsScreen() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [filter, setFilter] = useState<Filter>('pending');
  const query = useQuery(`admin:applications:${filter}`, () => listApplications(filter));
  useLiveReload([{ table: 'technician_applications' }], query.reload);

  const tone = (s: ApplicationStatus) => (s === 'pending' ? 'secondary' : s === 'approved' ? 'success' : 'neutral');

  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <SegmentedControl
        options={FILTERS.map((f) => ({ value: f, label: t(`admin.applications.filters.${f}`) }))}
        value={filter}
        onChange={setFilter}
      />
      <QueryBoundary query={query}>
        {(apps) =>
          apps.length === 0 ? (
            <EmptyState
              icon="person-add"
              title={t('admin.applications.emptyTitle')}
              message={t('admin.applications.emptyMessage')}
            />
          ) : (
            <>
              {apps.map((a) => (
                <ListRow
                  key={a.id}
                  icon="person-add"
                  title={a.full_name}
                  subtitle={[
                    a.specialties.map((s) => t(`assets.type.${s}`)).join(' + '),
                    t(`cities.${a.city}`),
                    formatDate(a.created_at.slice(0, 10), language),
                  ].join(' · ')}
                  badges={<Badge label={t(`apply.status.${a.status}`)} tone={tone(a.status)} />}
                  onPress={() => router.push({ pathname: '/admin/application/[id]', params: { id: a.id } })}
                />
              ))}
            </>
          )
        }
      </QueryBoundary>
    </Screen>
  );
}
