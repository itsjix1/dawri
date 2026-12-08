import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { errorDetail, friendlyError } from '@/lib/errors';
import type { QueryResult } from '@/lib/use-query';

import { ErrorState } from './error-state';
import { LoadingState } from './loading-state';

type Props<T> = {
  query: QueryResult<T>;
  children: (data: T) => ReactNode;
};

/**
 * The three states every screen must handle:
 *   loading (first load) → spinner
 *   failed (nothing to show) → message + Retry
 *   loaded → children(data)   (empty lists are handled by the screen itself)
 */
export function QueryBoundary<T>({ query, children }: Props<T>) {
  const { t } = useTranslation();
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) {
    return (
      <ErrorState
        title={t('errors.loadTitle')}
        message={friendlyError(query.error, t)}
        detail={errorDetail(query.error)}
        onRetry={query.reload}
      />
    );
  }
  return <LoadingState />;
}
