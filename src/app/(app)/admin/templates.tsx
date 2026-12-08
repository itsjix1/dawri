import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { EmptyState } from '@/components/empty-state';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { listAllTemplates } from '@/features/admin/api';
import { ListRow } from '@/components/list-row';
import { templateRuleText } from '@/features/admin/template-text';
import { localized } from '@/features/maintenance/display';
import { useQuery } from '@/lib/use-query';
import { useLanguage } from '@/providers/language-provider';

/** The maintenance templates every schedule is built from. */
export default function AdminTemplatesScreen() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const query = useQuery('admin:templates', listAllTemplates);
  return (
    <Screen edges={['bottom']} onRefresh={query.reload}>
      <AppText color="textMuted">{t('admin.templates.intro')}</AppText>
      <QueryBoundary query={query}>
        {(templates) =>
          templates.length === 0 ? (
            <EmptyState icon="construct" title={t('admin.templates.emptyTitle')} message={t('admin.templates.emptyMessage')} />
          ) : (
            <>
              {(['home', 'car'] as const).map((type) => [
                <AppText key={type} variant="heading">
                  {t(`assets.type.${type}`)}
                </AppText>,
                ...templates
                  .filter((tpl) => tpl.asset_type === type)
                  .map((tpl) => (
                    <ListRow
                      key={tpl.id}
                      icon={type === 'car' ? 'car-sport' : 'home'}
                      title={localized(tpl, 'title', language)}
                      subtitle={templateRuleText(tpl, t, language)}
                      muted={!tpl.is_active}
                      badges={!tpl.is_active ? <Badge label={t('admin.disabled')} tone="neutral" /> : null}
                      onPress={() => router.push({ pathname: '/admin/template/[id]', params: { id: tpl.id } })}
                    />
                  )),
              ])}
            </>
          )
        }
      </QueryBoundary>
    </Screen>
  );
}
