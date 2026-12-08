import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { EmptyState } from '@/components/empty-state';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { listJobs } from '@/features/bookings/api';
import { BookingCard } from '@/features/bookings/booking-card';
import type { Booking } from '@/features/bookings/types';
import { formatNumber } from '@/lib/format';
import { useLiveReload } from '@/lib/use-live-reload';
import { useQuery } from '@/lib/use-query';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing } from '@/theme';

/** How many finished jobs to list. */
const RECENT_DONE = 20;

/** Technicians only: new jobs to accept, upcoming ones, and recently finished. Live. */
export default function JobsScreen() {
  const { profile, session } = useAuth();
  const userId = session?.user.id ?? '';
  const isTechnician = profile?.role === 'technician';
  const query = useQuery(`jobs:${userId}`, () => listJobs(userId));
  useLiveReload(isTechnician ? [{ table: 'bookings', filter: `technician_id=eq.${userId}` }] : null, query.reload);

  if (profile && !isTechnician) return <Redirect href="/" />;

  return (
    <Screen edges={[]}>
      <QueryBoundary query={query}>{(jobs) => <JobList jobs={jobs} />}</QueryBoundary>
    </Screen>
  );
}

function JobList({ jobs }: { jobs: Booking[] }) {
  const { t } = useTranslation();
  const incoming = jobs.filter((j) => j.status === 'assigned');
  const upcoming = jobs.filter((j) => j.status === 'accepted' || j.status === 'on_the_way');
  const finished = jobs
    .filter((j) => j.status === 'done' || j.status === 'cancelled')
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, RECENT_DONE);

  if (jobs.length === 0) {
    return <EmptyState icon="briefcase" title={t('jobs.empty.title')} message={t('jobs.empty.message')} />;
  }

  return (
    <>
      <Section title={t('jobs.sections.incoming')} jobs={incoming} empty={t('jobs.sections.incomingEmpty')} />
      <Section title={t('jobs.sections.upcoming')} jobs={upcoming} empty={t('jobs.sections.upcomingEmpty')} />
      {finished.length > 0 ? <Section title={t('jobs.sections.finished')} jobs={finished} /> : null}
    </>
  );
}

function Section({ title, jobs, empty }: { title: string; jobs: Booking[]; empty?: string }) {
  const { language } = useLanguage();
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <AppText variant="heading">{title}</AppText>
        {jobs.length > 0 ? <Badge label={formatNumber(jobs.length, language)} tone="primary" /> : null}
      </View>
      {jobs.length === 0 && empty ? <AppText color="textMuted">{empty}</AppText> : null}
      {jobs.map((job) => (
        <BookingCard key={job.id} booking={job} forTechnician />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm, marginBottom: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
