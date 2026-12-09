import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { adminErrorMessage } from '@/features/admin/errors';
import { handleAreaRequests, listOpenAreaRequests } from '@/features/coverage/api';
import { groupAreaRequests } from '@/features/coverage/group';
import type { AreaRequestGroup } from '@/features/coverage/types';
import { formatDate, formatNumber } from '@/lib/format';
import { useLiveReload } from '@/lib/use-live-reload';
import { useQuery } from '@/lib/use-query';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing } from '@/theme';

/** "Notify me" requests from places without technicians, grouped by city and home/car. */
export default function AdminAreaRequestsScreen() {
  const { t } = useTranslation();
  const query = useQuery('admin:area-requests', async () => groupAreaRequests(await listOpenAreaRequests()));
  useLiveReload([{ table: 'area_requests' }], query.reload);
  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <AppText color="textMuted">{t('admin.areaRequests.intro')}</AppText>
      <QueryBoundary query={query}>
        {(groups) =>
          groups.length === 0 ? (
            <EmptyState icon="location" title={t('admin.areaRequests.emptyTitle')} message={t('admin.areaRequests.emptyMessage')} />
          ) : (
            <>
              {groups.map((g) => (
                <GroupCard key={`${g.assetType}:${g.city}`} group={g} onHandled={query.reload} />
              ))}
            </>
          )
        }
      </QueryBoundary>
    </Screen>
  );
}

function GroupCard({ group: g, onHandled }: { group: AreaRequestGroup; onHandled: () => void }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { play } = useFeedback();
  const [busy, setBusy] = useState(false);
  const where = `${t(`assets.type.${g.assetType}`)} · ${t(`cities.${g.city}`)}`;

  const onHandle = () =>
    Alert.alert(t('admin.areaRequests.handleTitle'), t('admin.areaRequests.handleMessage', { where }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('admin.areaRequests.handle'),
        onPress: async () => {
          setBusy(true);
          try {
            await handleAreaRequests(g.assetType, g.city);
            play('success');
            onHandled();
          } catch (e) {
            play('error');
            Alert.alert(t('common.error'), adminErrorMessage(e, t));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <Card>
      <View style={styles.row}>
        <AppText variant="heading" style={styles.flex}>
          {where}
        </AppText>
        <Badge label={t('admin.areaRequests.count', { n: formatNumber(g.requests.length, language) })} tone="secondary" />
      </View>
      {g.areas.length > 0 ? (
        <AppText color="textMuted">{t('admin.areaRequests.areas', { areas: g.areas.join('، ') })}</AppText>
      ) : null}
      {g.requests.map((r) => {
        const phone = r.profile?.phone;
        return (
          <Pressable
            key={r.id}
            accessibilityRole={phone ? 'button' : undefined}
            disabled={!phone}
            onPress={() => phone && void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`)}
            style={styles.person}>
            <AppText style={styles.flex}>
              {[r.profile?.full_name || t('admin.technicians.noName'), r.area].filter(Boolean).join(' · ')}
            </AppText>
            <AppText variant="caption" color={phone ? 'accentText' : 'textMuted'}>
              {phone ?? formatDate(r.created_at.slice(0, 10), language)}
            </AppText>
          </Pressable>
        );
      })}
      <Button title={t('admin.areaRequests.handle')} variant="ghost" onPress={onHandle} loading={busy} />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  flex: { flex: 1 },
});
