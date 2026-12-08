import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChips } from '@/components/choice-chips';
import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { TextField } from '@/components/text-field';
import type { Booking } from '@/features/bookings/types';
import { useFeedback } from '@/providers/feedback-provider';

import { assignBooking, cancelBookingAsAdmin, listTechnicians } from './api';
import { adminErrorMessage } from './errors';
import { checkReason } from './forms';
import type { AdminTechnician } from './types';

type Mode = 'reassign' | 'cancel' | null;

/** Admin, open booking: reassign to a technician or cancel, always with a reason. */
export function AdminBookingActions({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const { t } = useTranslation();
  const { play } = useFeedback();
  const [mode, setMode] = useState<Mode>(null);
  const [techs, setTechs] = useState<AdminTechnician[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [techId, setTechId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canReassign = ['pending', 'assigned', 'accepted'].includes(booking.status);

  const loadTechs = () => {
    setLoadError(null);
    listTechnicians().then(
      (all) =>
        setTechs(
          all
            .filter((x) => x.is_active && x.specialties.includes(booking.asset_type) && x.id !== booking.technician_id)
            // Same city first.
            .sort((a, b) => Number(b.cities.includes(booking.city)) - Number(a.cities.includes(booking.city))),
        ),
      setLoadError,
    );
  };

  const open = (next: Mode) => {
    setMode(next);
    setError(null);
    if (next === 'reassign' && !techs) loadTechs();
  };

  const submit = async () => {
    const reasonError = checkReason(reason);
    if (mode === 'reassign' && !techId) return setError(t('admin.bookings.pickTechnician'));
    if (reasonError) return setError(t(reasonError));
    const go = async () => {
      setBusy(true);
      setError(null);
      try {
        if (mode === 'reassign') await assignBooking(booking.id, techId!, reason.trim());
        else await cancelBookingAsAdmin(booking.id, reason);
        play('success');
        setMode(null);
        setReason('');
        onDone();
      } catch (e) {
        play('error');
        setError(adminErrorMessage(e, t));
      } finally {
        setBusy(false);
      }
    };
    if (mode === 'cancel') {
      Alert.alert(t('admin.bookings.cancelTitle'), t('admin.bookings.cancelMessage'), [
        { text: t('common.back'), style: 'cancel' },
        { text: t('bookings.cancel.confirm'), style: 'destructive', onPress: () => void go() },
      ]);
    } else {
      await go();
    }
  };

  if (!mode) {
    return (
      <>
        {canReassign ? (
          <Button
            title={booking.technician_id ? t('admin.bookings.reassign') : t('admin.bookings.assign')}
            variant="secondary"
            onPress={() => open('reassign')}
          />
        ) : null}
        <Button title={t('admin.bookings.cancel')} variant="danger" onPress={() => open('cancel')} />
      </>
    );
  }

  return (
    <Card>
      <AppText variant="heading">
        {mode === 'reassign' ? t('admin.bookings.reassign') : t('admin.bookings.cancel')}
      </AppText>
      {mode === 'reassign' ? (
        techs ? (
          techs.length === 0 ? (
            <AppText color="textMuted">{t('admin.bookings.noTechnicians')}</AppText>
          ) : (
            <ChoiceChips
              accessibilityLabel={t('admin.bookings.pickTechnician')}
              options={techs.map((x) => ({
                value: x.id,
                label: `${x.full_name}${x.cities.includes(booking.city) ? '' : ` (${t('admin.bookings.otherCity')})`}${x.is_verified ? '' : ` · ${t('admin.technicians.notVerified')}`}`,
              }))}
              value={techId}
              onChange={setTechId}
            />
          )
        ) : loadError ? (
          <ErrorState title={t('errors.loadTitle')} message={adminErrorMessage(loadError, t)} onRetry={loadTechs} />
        ) : (
          <LoadingState />
        )
      ) : null}
      <TextField
        label={t('admin.bookings.reason')}
        placeholder={t('admin.bookings.reasonPlaceholder')}
        value={reason}
        onChangeText={setReason}
        maxLength={300}
      />
      {error ? (
        <AppText color="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
      <Button
        title={mode === 'reassign' ? t('admin.bookings.confirmReassign') : t('admin.bookings.confirmCancel')}
        variant={mode === 'cancel' ? 'danger' : 'primary'}
        onPress={submit}
        loading={busy}
      />
      <Button title={t('common.back')} variant="ghost" onPress={() => setMode(null)} disabled={busy} />
    </Card>
  );
}
