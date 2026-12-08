import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { QueryBoundary } from '@/components/query-boundary';
import { RoleBadge } from '@/components/role-badge';
import { Screen } from '@/components/screen';
import { listAssets } from '@/features/assets/api';
import { listLogs } from '@/features/history/api';
import { formatIQD } from '@/features/history/display';
import { yearTotal } from '@/features/history/spending';
import { listTasks } from '@/features/maintenance/api';
import { parts, todayISO } from '@/features/maintenance/dates';
import { isDueThisMonth } from '@/features/maintenance/schedule';
import { TaskRow } from '@/features/maintenance/task-row';
import { sortByUrgency, withStatus } from '@/features/maintenance/task-view';
import { errorDetail, friendlyError } from '@/lib/errors';
import { formatNumber } from '@/lib/format';
import { useQuery } from '@/lib/use-query';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { radius, spacing, useTheme, type ThemeColors } from '@/theme';

/** How many tasks the "Next up" list shows. */
const NEXT_TASKS = 5;

export default function HomeScreen() {
  const { t } = useTranslation();
  const { profile, profileStatus, profileError, retryProfile } = useAuth();
  const { colors } = useTheme();
  const dashboard = useQuery('dashboard', async () => {
    const [assets, tasks, logs] = await Promise.all([listAssets(), listTasks(), listLogs()]);
    return { assets, tasks, logs };
  });
  const { language } = useLanguage();

  if (profileStatus === 'error') {
    return (
      <Screen edges={[]}>
        <ErrorState
          title={t('profile.loadError.title')}
          message={friendlyError(profileError, t)}
          detail={errorDetail(profileError)}
          onRetry={retryProfile}
        />
      </Screen>
    );
  }
  if (!profile) {
    return (
      <Screen edges={[]}>
        <LoadingState />
      </Screen>
    );
  }

  if (profile.role === 'technician') return <Redirect href="/jobs" />;

  const name = profile.full_name.split(' ')[0];

  return (
    <Screen edges={[]} onRefresh={dashboard.reload}>
      <View style={styles.header}>
        <AppText variant="display">
          {name ? t('home.greeting', { name }) : t('home.greetingNoName')}
        </AppText>
        <AppText color="textMuted">{t('home.subtitle')}</AppText>
        {profile.role !== 'customer' ? <RoleBadge role={profile.role} /> : null}
      </View>

      <QueryBoundary query={dashboard}>
        {({ assets, tasks, logs }) => {
          if (assets.length === 0) {
            return (
              <EmptyState
                icon="sparkles"
                title={t('home.empty.title')}
                message={t('home.empty.message')}
                actionTitle={t('assets.addFirst')}
                onAction={() => router.push('/asset/new')}
              />
            );
          }

          const today = todayISO();
          const views = tasks.map((task) => withStatus(task, today));
          const overdue = views.filter((v) => v.status === 'overdue').length;
          const thisMonth = views.filter(
            (v) => v.status !== 'overdue' && v.status !== 'done' && isDueThisMonth(v.next_due_date, today),
          ).length;
          const next = sortByUrgency(views.filter((v) => v.status !== 'done')).slice(0, NEXT_TASKS);

          return (
            <>
              <View style={styles.stats}>
                <StatCard
                  icon="alert-circle"
                  label={t('home.stats.overdue')}
                  value={overdue}
                  tone={overdue > 0 ? 'alert' : 'calm'}
                />
                <StatCard icon="calendar" label={t('home.stats.thisMonth')} value={thisMonth} tone="highlight" />
              </View>

              <Card style={styles.spent}>
                <Ionicons name="wallet" size={22} color={colors.accentText} />
                <View style={styles.flex}>
                  <AppText variant="caption" color="textMuted">
                    {t('home.spentThisYear')}
                  </AppText>
                  <AppText variant="heading">
                    {formatIQD(yearTotal(logs, parts(today).year), t, language)}
                  </AppText>
                </View>
              </Card>

              <AppText variant="heading" style={styles.sectionTitle}>
                {t('home.nextTasks')}
              </AppText>
              {next.length === 0 ? (
                <Card>
                  <AppText color="success">{t('home.allCaughtUp')}</AppText>
                </Card>
              ) : (
                next.map((task) => <TaskRow key={task.id} task={task} showAsset />)
              )}
            </>
          );
        }}
      </QueryBoundary>
    </Screen>
  );
}

type Tone = 'alert' | 'highlight' | 'calm';

const TONES: Record<Tone, { bg: keyof ThemeColors; fg: keyof ThemeColors }> = {
  alert: { bg: 'secondary', fg: 'onSecondary' }, // coral when something is overdue
  highlight: { bg: 'primary', fg: 'onPrimary' }, // sand
  calm: { bg: 'surface', fg: 'text' },
};

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  tone: Tone;
}) {
  const { colors } = useTheme();
  const { language } = useLanguage();
  const { bg, fg } = TONES[tone];
  return (
    <Card
      style={[styles.stat, { backgroundColor: colors[bg] }]}
      accessible
      accessibilityLabel={`${label}: ${value}`}>
      <Ionicons name={icon} size={24} color={colors[fg]} />
      <AppText variant="display" color={fg}>
        {formatNumber(value, language)}
      </AppText>
      <AppText variant="label" color={fg}>
        {label}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs, marginBottom: spacing.sm },
  stats: { flexDirection: 'row', gap: spacing.md },
  stat: { flex: 1, gap: spacing.xs, borderRadius: radius.lg },
  sectionTitle: { marginTop: spacing.sm },
  spent: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xxs },
});
