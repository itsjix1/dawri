import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { listAllServices } from '@/features/admin/api';
import { ListRow } from '@/components/list-row';
import { formatPrice, serviceTitle } from '@/features/bookings/display';
import { servicePriceView } from '@/features/bookings/rules';
import { useQuery } from '@/lib/use-query';
import { useLanguage } from '@/providers/language-provider';

/** All services, active and disabled, by asset type. */
export default function AdminServicesScreen() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const query = useQuery('admin:services', listAllServices);
  const add = () => router.push({ pathname: '/admin/service/[id]', params: { id: 'new' } });
  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <Button title={t('admin.services.add')} variant="secondary" onPress={add} />
      <QueryBoundary query={query}>
        {(services) =>
          services.length === 0 ? (
            <EmptyState icon="pricetags" title={t('admin.services.emptyTitle')} message={t('admin.services.emptyMessage')} />
          ) : (
            <>
              {(['home', 'car'] as const).map((type) => {
                const list = services.filter((s) => s.asset_type === type);
                if (list.length === 0) return null;
                return [
                  <AppText key={type} variant="heading">
                    {t(`assets.type.${type}`)}
                  </AppText>,
                  ...list.map((s) => (
                    <ListRow
                      key={s.id}
                      icon={type === 'car' ? 'car-sport' : 'home'}
                      title={serviceTitle(s, language)}
                      subtitle={
                        s.per_unit
                          ? t('admin.services.pricePerUnit', { price: formatPrice(servicePriceView(s, 1), t, language) })
                          : formatPrice(servicePriceView(s, 1), t, language)
                      }
                      muted={!s.is_active}
                      badges={
                        <>
                          {s.pricing_type === 'estimated' ? <Badge label={t('quotes.badge')} tone="primary" /> : null}
                          {!s.is_active ? <Badge label={t('admin.disabled')} tone="neutral" /> : null}
                        </>
                      }
                      onPress={() => router.push({ pathname: '/admin/service/[id]', params: { id: s.id } })}
                    />
                  )),
                ];
              })}
            </>
          )
        }
      </QueryBoundary>
    </Screen>
  );
}
