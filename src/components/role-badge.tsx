import { useTranslation } from 'react-i18next';

import type { UserRole } from '@/features/profile/types';

import { Badge } from './badge';

export function RoleBadge({ role }: { role: UserRole }) {
  const { t } = useTranslation();
  return <Badge label={t(`roles.${role}`)} />;
}
