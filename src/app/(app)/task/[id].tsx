import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { ASSET_ICON } from '@/features/assets/display';
import { findOpenBookingForTask } from '@/features/bookings/api';
import type { Booking } from '@/features/bookings/types';
import { listLogs } from '@/features/history/api';
import { LogRow } from '@/features/history/log-row';
import type { LogWithContext } from '@/features/history/types';
import { getTask, type TaskWithContext } from '@/features/maintenance/api';
import { todayISO } from '@/features/maintenance/dates';
import { dueText, localized, STATUS_TONE } from '@/features/maintenance/display';
import { estimatedCost } from '@/features/maintenance/generate';
import { MarkDoneForm } from '@/features/maintenance/mark-done-form';
import { withStatus } from '@/features/maintenance/task-view';
import { formatDate, formatNumber } from '@/lib/format';
import { useQuery } from '@/lib/use-query';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { radius, spacing, useTheme } from '@/theme';

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(`task:${id}`, async () => {
    const task = await getTask(id);
    const [allLogs, openBooking] = await Promise.all([listLogs(task.asset_id), findOpenBookingForTask(task.id)]);
    const logs = allLogs.filter((log) => log.task_id === task.id);
    return { task, logs, openBooking };
  });
  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <QueryBoundary query={query}>
        {({ task, logs, openBooking }) => (
          <TaskDetail task={task} logs={logs} openBooking={openBooking} reload={query.reload} />
        )}
      </QueryBoundary>
    </Screen>
  );
}

function TaskDetail({
  task: raw,
  logs,
  openBooking,
  reload,
}: {
  task: TaskWithContext;
  logs: LogWithContext[];
  openBooking: Booking | null;
  reload: () => void;
}) {
  const { isGuest } = useAuth();
  const { t } = useTranslation();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const [marking, setMarking] = useState(false);
  const [justDone, setJustDone] = useState(false);

  const task = withStatus(raw, todayISO());
  const { template, asset } = task;
  const cost = estimatedCost(template, asset.home_details);

  return (
    <>
      <Card>
        <AppText variant="title">{localized(template, 'title', language)}</AppText>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/asset/[id]', params: { id: asset.id } })}
          style={styles.assetLink}>
          <Ionicons name={ASSET_ICON[asset.type]} size={16} color={colors.accentText} />
          <AppText variant="label" color="accentText">
            {asset.name}
          </AppText>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={colors.accentText} />
        </Pressable>
        <Badge label={t(`tasks.status.${task.status}`)} tone={STATUS_TONE[task.status]} />
        <AppText color="textMuted">{dueText(task, t, language)}</AppText>
      </Card>

      {justDone ? (
        <Card variant="highlight" accessibilityRole="alert">
          <AppText variant="label" color="onPrimary">
            {t('tasks.markDone.success')}
          </AppText>
        </Card>
      ) : null}

      {marking ? (
        <MarkDoneForm
          task={raw}
          onCancel={() => setMarking(false)}
          onDone={() => {
            setMarking(false);
            setJustDone(true);
            reload();
          }}
        />
      ) : (
        <Button title={t('tasks.markDone.button')} onPress={() => setMarking(true)} />
      )}

      {/* Book a technician: an open booking shows instead; guests create an account first. */}
      {openBooking ? (
        <Button
          title={t('bookings.viewOpen', { status: t(`bookings.status.${openBooking.status}`) })}
          variant="secondary"
          onPress={() => router.push({ pathname: '/booking/[id]', params: { id: openBooking.id } })}
        />
      ) : (
        <Button
          title={t('bookings.book')}
          variant="secondary"
          onPress={() => {
            if (isGuest) {
              Alert.alert(t('bookings.guest.title'), t('bookings.guest.message'), [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('guest.createAccount'), onPress: () => router.push('/account/create') },
              ]);
              return;
            }
            router.push({ pathname: '/booking/new', params: { taskId: raw.id } });
          }}
        />
      )}

      <InfoCard icon="information-circle" title={t('tasks.detail.what')}>
        <AppText>{localized(template, 'description', language)}</AppText>
      </InfoCard>

      <InfoCard icon="shield-checkmark" title={t('tasks.detail.why')}>
        <AppText>{localized(template, 'why', language)}</AppText>
      </InfoCard>

      <InfoCard icon="cash" title={t('tasks.detail.cost')}>
        <AppText variant="heading">
          {cost.max === 0
            ? t('tasks.detail.costFree')
            : cost.min === 0
              ? t('tasks.detail.costUpTo', { max: formatNumber(cost.max, language) })
              : t('tasks.detail.costRange', {
                  min: formatNumber(cost.min, language),
                  max: formatNumber(cost.max, language),
                })}
        </AppText>
        {template.per_unit && asset.home_details ? (
          <AppText variant="caption" color="textMuted">
            {t('tasks.detail.costPerUnit', { n: formatNumber(Math.max(1, asset.home_details.ac_split_units), language) })}
          </AppText>
        ) : null}
        <AppText variant="caption" color="textMuted">
          {t('tasks.detail.costNote')}
        </AppText>
      </InfoCard>

      <InfoCard icon="time" title={t('tasks.detail.lastDone')}>
        <AppText>
          {task.last_done_date
            ? [
                formatDate(task.last_done_date, language),
                task.last_done_km !== null
                  ? t('tasks.due.kmAt', { km: formatNumber(task.last_done_km, language) })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : t('tasks.detail.neverRecorded')}
        </AppText>
      </InfoCard>

      <View style={styles.historyHeader}>
        <AppText variant="heading">{t('history.title')}</AppText>
      </View>
      {logs.length === 0 ? (
        <AppText color="textMuted">{t('history.emptyTask')}</AppText>
      ) : (
        logs.map((log) => <LogRow key={log.id} log={log} />)
      )}
    </>
  );
}

function InfoCard({
  icon,
  title,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Card>
      <View style={styles.infoTitle}>
        <View style={[styles.infoIcon, { backgroundColor: colors.surfaceMuted }]}>
          <Ionicons name={icon} size={18} color={colors.accentText} />
        </View>
        <AppText variant="label" color="textMuted">
          {title}
        </AppText>
      </View>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  assetLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start' },
  infoTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  historyHeader: { marginTop: spacing.sm },
  infoIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
