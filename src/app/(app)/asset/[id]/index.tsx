import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { deleteAsset, getAsset } from '@/features/assets/api';
import { ASSET_ICON, assetSubtitle } from '@/features/assets/display';
import type { Asset } from '@/features/assets/types';
import { listLogs } from '@/features/history/api';
import { LogRow } from '@/features/history/log-row';
import { spendingSummary } from '@/features/history/spending';
import { SpendingCard } from '@/features/history/spending-card';
import type { LogWithContext } from '@/features/history/types';
import { listTasks, type TaskWithContext } from '@/features/maintenance/api';
import { todayISO } from '@/features/maintenance/dates';
import { STATUS_TONE } from '@/features/maintenance/display';
import { TaskRow } from '@/features/maintenance/task-row';
import { groupByStatus, sortByUrgency, STATUS_ORDER, withStatus } from '@/features/maintenance/task-view';
import { friendlyError } from '@/lib/errors';
import { useQuery } from '@/lib/use-query';
import { useLanguage } from '@/providers/language-provider';
import { radius, spacing, useTheme } from '@/theme';

export default function AssetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(`asset:${id}`, async () => {
    const [asset, tasks, logs] = await Promise.all([getAsset(id), listTasks(id), listLogs(id)]);
    return { asset, tasks, logs };
  });

  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <Stack.Screen options={{ title: query.data?.asset.name ?? '' }} />
      <QueryBoundary query={query}>{(data) => <AssetDetail {...data} />}</QueryBoundary>
    </Screen>
  );
}

/** How many history records to show before "Show all". */
const LOGS_PREVIEW = 5;

function AssetDetail({
  asset,
  tasks,
  logs,
}: {
  asset: Asset;
  tasks: TaskWithContext[];
  logs: LogWithContext[];
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors } = useTheme();
  const [deleting, setDeleting] = useState(false);
  const [allLogs, setAllLogs] = useState(false);

  const today = todayISO();
  const groups = groupByStatus(sortByUrgency(tasks.map((task) => withStatus(task, today))));

  const onDelete = () => {
    Alert.alert(t('assets.delete.title'), t('assets.delete.message', { name: asset.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('assets.delete.confirm'),
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await deleteAsset(asset.id);
            router.back();
          } catch (e) {
            setDeleting(false);
            Alert.alert(t('common.error'), friendlyError(e, t));
          }
        },
      },
    ]);
  };

  return (
    <>
      <Card>
        <View style={styles.infoRow}>
          <View style={[styles.icon, { backgroundColor: colors.primary }]}>
            <Ionicons name={ASSET_ICON[asset.type]} size={28} color={colors.onPrimary} />
          </View>
          <View style={styles.flex}>
            <AppText variant="heading">{asset.name}</AppText>
            <AppText color="textMuted">{assetSubtitle(asset, t, language)}</AppText>
          </View>
          <IconButton
            icon="pencil"
            variant="primary"
            accessibilityLabel={t('assets.edit')}
            onPress={() => router.push({ pathname: '/asset/[id]/edit', params: { id: asset.id } })}
          />
        </View>
        {asset.home_details ? (
          <View style={styles.badges}>
            {asset.home_details.has_water_tank ? <Badge tone="neutral" label={t('assets.form.hasWaterTank')} /> : null}
            {asset.home_details.has_ro_filter ? <Badge tone="neutral" label={t('assets.form.hasRoFilter')} /> : null}
          </View>
        ) : null}
      </Card>

      {tasks.length === 0 ? (
        <EmptyState
          icon="checkmark-done"
          title={t('assets.detail.noTasksTitle')}
          message={t('assets.detail.noTasksMessage')}
        />
      ) : (
        STATUS_ORDER.filter((status) => groups[status].length > 0).map((status) => (
          <View key={status} style={styles.section}>
            <View style={styles.sectionHeader}>
              <AppText variant="heading">{t(`tasks.status.${status}`)}</AppText>
              <Badge tone={STATUS_TONE[status]} label={String(groups[status].length)} />
            </View>
            {groups[status].map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
          </View>
        ))
      )}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <AppText variant="heading" style={styles.flex}>
            {t('history.title')}
          </AppText>
          <Button
            title={t('history.add')}
            variant="ghost"
            onPress={() => router.push({ pathname: '/history/new', params: { assetId: asset.id } })}
          />
        </View>
        {logs.length > 0 ? <SpendingCard summary={spendingSummary(logs, today)} /> : null}
        {logs.length === 0 ? (
          <AppText color="textMuted">{t('history.empty')}</AppText>
        ) : (
          (allLogs ? logs : logs.slice(0, LOGS_PREVIEW)).map((log) => <LogRow key={log.id} log={log} />)
        )}
        {!allLogs && logs.length > LOGS_PREVIEW ? (
          <Button
            title={t('history.showAll', { n: logs.length })}
            variant="ghost"
            onPress={() => setAllLogs(true)}
          />
        ) : null}
      </View>

      {asset.type === 'car' ? (
        <Button
          title={t('odometer.update')}
          variant="secondary"
          onPress={() => router.push({ pathname: '/asset/[id]/odometer', params: { id: asset.id } })}
        />
      ) : null}

      <View style={styles.spacer} />
      <Button title={t('assets.delete.button')} variant="danger" onPress={onDelete} loading={deleting} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: spacing.xs },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  section: { gap: spacing.sm, marginTop: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  spacer: { flex: 1, minHeight: spacing.lg },
});
