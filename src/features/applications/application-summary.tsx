import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { formatDate, formatNumber } from '@/lib/format';
import { useLanguage } from '@/providers/language-provider';
import { spacing, useTheme } from '@/theme';

import type { TechnicianApplication } from './types';

/** What the person applied with: specialties, where, phone, experience. */
export function ApplicationSummary({ application: a }: { application: TechnicianApplication }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const where = [t(`cities.${a.city}`), a.areas.join('، ')].filter(Boolean).join(' · ');
  return (
    <View style={styles.list}>
      <Row icon="construct" label={a.specialties.map((s) => t(`assets.type.${s}`)).join(' + ')} />
      <Row icon="location" label={where} />
      <Row icon="call" label={a.phone} />
      <Row icon="ribbon" label={t('apply.yearsValue', { n: formatNumber(a.experience_years, language) })} />
      {a.experience ? <AppText color="textMuted">{a.experience}</AppText> : null}
      <AppText variant="caption" color="textMuted">
        {t('apply.sentOn', { date: formatDate(a.created_at.slice(0, 10), language) })}
      </AppText>
    </View>
  );
}

function Row({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={18} color={colors.accentText} />
      <AppText style={styles.flex}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
