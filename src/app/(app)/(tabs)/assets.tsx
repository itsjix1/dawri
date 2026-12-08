import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { listAssets } from '@/features/assets/api';
import { AssetCard } from '@/features/assets/asset-card';
import { listTasks } from '@/features/maintenance/api';
import { todayISO } from '@/features/maintenance/dates';
import { countByStatus, withStatus } from '@/features/maintenance/task-view';
import { useQuery } from '@/lib/use-query';

export default function AssetsScreen() {
  const { t } = useTranslation();
  const query = useQuery('assets', async () => {
    const [assets, tasks] = await Promise.all([listAssets(), listTasks()]);
    return { assets, tasks };
  });

  return (
    <Screen edges={[]} onRefresh={query.reload}>
      <QueryBoundary query={query}>
        {({ assets, tasks }) => {
          if (assets.length === 0) {
            return (
              <EmptyState
                icon="home"
                title={t('assets.empty.title')}
                message={t('assets.empty.message')}
                actionTitle={t('assets.addFirst')}
                onAction={() => router.push('/asset/new')}
              />
            );
          }
          const today = todayISO();
          const views = tasks.map((task) => withStatus(task, today));
          return (
            <>
              {assets.map((asset) => (
                <AssetCard
                  key={asset.id}
                  asset={asset}
                  counts={countByStatus(views.filter((v) => v.asset_id === asset.id))}
                />
              ))}
              <Button title={t('assets.add')} variant="ghost" onPress={() => router.push('/asset/new')} />
            </>
          );
        }}
      </QueryBoundary>
    </Screen>
  );
}
