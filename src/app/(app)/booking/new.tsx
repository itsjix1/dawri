import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChips } from '@/components/choice-chips';
import { EmptyState } from '@/components/empty-state';
import { FormError } from '@/components/form-error';
import { QueryBoundary } from '@/components/query-boundary';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { createBooking, listServices } from '@/features/bookings/api';
import { CITY_CODES, cityFromText, type CityCode } from '@/features/bookings/cities';
import { formatPrice, serviceDescription, serviceTitle } from '@/features/bookings/display';
import {
  bookableDates,
  bookingErrorKey,
  servicePriceView,
  sortServicesForTask,
  toAsciiDigits,
  validateDetails,
  type DetailsErrors,
  type DetailsForm,
  type PriceView,
} from '@/features/bookings/rules';
import { TIME_SLOTS, type Service, type TimeSlot } from '@/features/bookings/types';
import { isServiceAvailable } from '@/features/coverage/api';
import { NotAvailableCard } from '@/features/coverage/not-available-card';
import { getTask, type TaskWithContext } from '@/features/maintenance/api';
import { todayISO, type ISODate } from '@/features/maintenance/dates';
import { localized } from '@/features/maintenance/display';
import { devErrorDetail, friendlyError } from '@/lib/errors';
import { formatDate, formatNumber } from '@/lib/format';
import { logHandled } from '@/lib/log';
import { useQuery } from '@/lib/use-query';
import { useAuth } from '@/providers/auth-provider';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';
import { radius, spacing, useTheme } from '@/theme';

/** Book a technician for a task: service → date & time → address → confirm. */
export default function NewBookingScreen() {
  const { t } = useTranslation();
  const { taskId } = useLocalSearchParams<{ taskId: string }>();
  const query = useQuery(`booking-new:${taskId}`, async () => {
    const task = await getTask(taskId);
    const services = await listServices(task.asset.type);
    return { task, services: sortServicesForTask(services, task.template_id) };
  });
  return (
    <Screen edges={['bottom']}>
      <QueryBoundary query={query}>
        {({ task, services }) =>
          services.length === 0 ? (
            <EmptyState
              icon="construct"
              title={t('bookings.new.noServicesTitle')}
              message={t('bookings.new.noServicesMessage')}
            />
          ) : (
            <BookingWizard task={task} services={services} />
          )
        }
      </QueryBoundary>
    </Screen>
  );
}

type Step = 1 | 2 | 3 | 4;

function BookingWizard({ task, services }: { task: TaskWithContext; services: Service[] }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { profile } = useAuth();
  const { play } = useFeedback();
  const acUnits = task.asset.home_details?.ac_split_units ?? null;

  const [step, setStep] = useState<Step>(1);
  const [serviceId, setServiceId] = useState(services[0].id);
  const dates = bookableDates(todayISO());
  const [date, setDate] = useState<ISODate>(dates[0]);
  const [slot, setSlot] = useState<TimeSlot>('morning');
  const [city, setCity] = useState<CityCode>(cityFromText(profile?.city));
  const [details, setDetails] = useState<DetailsForm>({
    area: '',
    address: '',
    phone: profile?.phone ?? '',
    notes: '',
  });
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ message: string; detail?: string } | null>(null);

  const service = services.find((s) => s.id === serviceId) ?? services[0];
  const price = servicePriceView(service, acUnits);
  const estimated = service.pricing_type === 'estimated';

  // Does any technician work on this asset type in the chosen city? (Checked again on confirm.)
  const assetType = task.asset.type;
  const coverage = useQuery(`coverage:${assetType}:${city}`, () => isServiceAvailable(assetType, city));
  const [refusedCity, setRefusedCity] = useState<CityCode | null>(null);
  const unavailable = coverage.data === false || refusedCity === city;

  const goToConfirm = () => {
    const found = validateDetails(details);
    setErrors(found);
    if (Object.keys(found).length === 0) setStep(4);
  };

  const onConfirm = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const id = await createBooking({
        assetId: task.asset.id,
        taskId: task.id,
        serviceId: service.id,
        date,
        slot,
        city,
        area: details.area,
        address: details.address,
        phone: toAsciiDigits(details.phone),
        notes: details.notes.trim() || null,
      });
      play('created');
      // Replace the wizard with the booking, so "back" returns to the task.
      router.replace({ pathname: '/booking/[id]', params: { id } });
    } catch (e) {
      play('error');
      // The full database error (message, code, details, hint) goes to the Metro log
      // and, in development builds, under the message on screen.
      logHandled('create_booking failed', e);
      if ((e as { message?: string } | null)?.message?.includes('NOT_AVAILABLE')) {
        // Nobody works there (any more): back to the address step, which offers "Notify me".
        setRefusedCity(city);
        setStep(3);
        setSaving(false);
        return;
      }
      const key = bookingErrorKey(e);
      setSaveError({ message: key ? t(key) : friendlyError(e, t), detail: devErrorDetail(e) });
      setSaving(false);
    }
  };

  const err = (key?: string) => (key ? t(key) : null);

  return (
    <>
      <View style={styles.header}>
        <AppText variant="caption" color="textMuted">
          {t('assets.new.step', { step: formatNumber(step, language), total: formatNumber(4, language) })}
        </AppText>
        <AppText variant="title">{t(`bookings.new.stepTitle.${step}`)}</AppText>
        <AppText color="textMuted">
          {localized(task.template, 'title', language)} · {task.asset.name}
        </AppText>
      </View>

      {step === 1 ? (
        <>
          {services.map((s) => (
            <ServiceOption
              key={s.id}
              service={s}
              price={servicePriceView(s, acUnits)}
              acUnits={acUnits}
              recommended={s.template_ids.includes(task.template_id)}
              selected={s.id === serviceId}
              onPress={() => setServiceId(s.id)}
            />
          ))}
          <AppText variant="caption" color="textMuted">
            {t('bookings.new.fixedPriceNote')}
          </AppText>
          <Button title={t('common.next')} onPress={() => setStep(2)} />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <AppText variant="label" color="textMuted">
            {t('bookings.new.date')}
          </AppText>
          <ChoiceChips
            accessibilityLabel={t('bookings.new.date')}
            options={dates.map((d) => ({ value: d, label: formatDate(d, language) }))}
            value={date}
            onChange={setDate}
          />
          <AppText variant="label" color="textMuted">
            {t('bookings.new.slot')}
          </AppText>
          <ChoiceChips
            accessibilityLabel={t('bookings.new.slot')}
            options={TIME_SLOTS.map((s) => ({ value: s, label: t(`bookings.slotsLong.${s}`) }))}
            value={slot}
            onChange={setSlot}
          />
          <Button title={t('common.next')} onPress={() => setStep(3)} />
          <Button title={t('common.back')} variant="ghost" onPress={() => setStep(1)} />
        </>
      ) : null}

      {step === 3 ? (
        <>
          <AppText variant="label" color="textMuted">
            {t('bookings.new.city')}
          </AppText>
          <ChoiceChips
            accessibilityLabel={t('bookings.new.city')}
            options={CITY_CODES.map((c) => ({ value: c, label: t(`cities.${c}`) }))}
            value={city}
            onChange={setCity}
          />
          {unavailable ? (
            <NotAvailableCard
              key={`${assetType}:${city}`}
              assetType={assetType}
              city={city}
              area={details.area}
              serviceId={service.id}
            />
          ) : null}
          <TextField
            label={t('bookings.new.area')}
            placeholder={t('bookings.new.areaPlaceholder')}
            value={details.area}
            onChangeText={(area) => setDetails((d) => ({ ...d, area }))}
            error={err(errors.area)}
            maxLength={60}
          />
          <TextField
            label={t('bookings.new.address')}
            placeholder={t('bookings.new.addressPlaceholder')}
            value={details.address}
            onChangeText={(address) => setDetails((d) => ({ ...d, address }))}
            error={err(errors.address)}
            multiline
            maxLength={300}
          />
          <TextField
            label={t('bookings.new.phone')}
            placeholder={t('profile.phonePlaceholder')}
            value={details.phone}
            onChangeText={(phone) => setDetails((d) => ({ ...d, phone }))}
            error={err(errors.phone)}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            maxLength={20}
          />
          <TextField
            label={t('bookings.new.notes')}
            placeholder={t('bookings.new.notesPlaceholder')}
            value={details.notes}
            onChangeText={(notes) => setDetails((d) => ({ ...d, notes }))}
            error={err(errors.notes)}
            multiline
            maxLength={500}
          />
          <Button title={t('common.next')} onPress={goToConfirm} disabled={unavailable} />
          <Button title={t('common.back')} variant="ghost" onPress={() => setStep(2)} />
        </>
      ) : null}

      {step === 4 ? (
        <>
          <Card>
            <SummaryRow icon="construct" label={serviceTitle(service, language)} />
            <SummaryRow icon={task.asset.type === 'car' ? 'car-sport' : 'home'} label={task.asset.name} />
            <SummaryRow
              icon="calendar"
              label={`${formatDate(date, language)} · ${t(`bookings.slotsLong.${slot}`)}`}
            />
            <SummaryRow icon="location" label={`${t(`cities.${city}`)} · ${details.area.trim()}`} />
            <AppText color="textMuted">{details.address.trim()}</AppText>
            <SummaryRow icon="call" label={toAsciiDigits(details.phone.trim())} />
            {details.notes.trim() ? <AppText color="textMuted">{details.notes.trim()}</AppText> : null}
          </Card>
          <Card variant="highlight">
            <AppText variant="label" color="onPrimary">
              {estimated ? t('quotes.estimatedTotal') : t('bookings.new.total')}
            </AppText>
            <AppText variant="display" color="onPrimary">
              {formatPrice(price, t, language)}
            </AppText>
            {estimated ? (
              <AppText variant="caption" color="onPrimary">
                {t('quotes.estimatedNote')}
              </AppText>
            ) : null}
            <AppText variant="caption" color="onPrimary">
              {t('bookings.new.payNote')}
            </AppText>
          </Card>
          <FormError message={saveError?.message ?? null} detail={saveError?.detail} />
          <Button title={t('bookings.new.confirm')} onPress={onConfirm} loading={saving} />
          <Button title={t('common.back')} variant="ghost" onPress={() => setStep(3)} disabled={saving} />
        </>
      ) : null}
    </>
  );
}

function ServiceOption({
  service,
  price,
  acUnits,
  recommended,
  selected,
  onPress,
}: {
  service: Service;
  price: PriceView;
  acUnits: number | null;
  recommended: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.option,
        { backgroundColor: colors.surface, borderColor: selected ? colors.primary : 'transparent' },
      ]}>
      <View style={styles.optionTop}>
        <AppText variant="label" style={styles.flex}>
          {serviceTitle(service, language)}
        </AppText>
        <AppText variant="heading" color="accentText">
          {formatPrice(price, t, language)}
        </AppText>
      </View>
      <AppText variant="caption" color="textMuted">
        {serviceDescription(service, language)}
      </AppText>
      <View style={styles.optionTop}>
        {recommended ? <Badge label={t('bookings.new.recommended')} tone="primary" /> : null}
        {service.pricing_type === 'estimated' ? <Badge label={t('quotes.badge')} tone="neutral" /> : null}
        <AppText variant="caption" color="textMuted">
          {t('bookings.new.duration', { n: formatNumber(service.duration_minutes, language) })}
        </AppText>
        {service.per_unit ? (
          <AppText variant="caption" color="textMuted">
            {t('bookings.new.perUnit', {
              price: formatPrice(servicePriceView(service, 1), t, language),
              n: formatNumber(Math.max(1, acUnits ?? 1), language),
            })}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

function SummaryRow({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.summaryRow}>
      <Ionicons name={icon} size={18} color={colors.accentText} />
      <AppText style={styles.flex}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs },
  flex: { flex: 1 },
  option: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 2 },
  optionTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
