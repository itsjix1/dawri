import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FormError } from '@/components/form-error';
import { TextField } from '@/components/text-field';
import { parseAmount } from '@/features/admin/forms';
import { formatIQD } from '@/features/history/display';
import { devErrorDetail, friendlyError } from '@/lib/errors';
import { logHandled } from '@/lib/log';
import { useFeedback } from '@/providers/feedback-provider';
import { useLanguage } from '@/providers/language-provider';

import { respondToQuote, sendQuote } from './api';
import { formatPrice } from './display';
import { awaitsQuoteDecision, bookingErrorKey, canSendQuote, toAsciiDigits } from './rules';
import type { Booking } from './types';

type Props = { booking: Booking; viewer: 'customer' | 'technician' | 'admin'; onChanged: () => void };

/**
 * Estimated services: the technician sends the final price after inspecting, the
 * customer approves it (work may start) or rejects it (booking cancelled).
 * Shows nothing for fixed-price bookings.
 */
export function QuoteCard({ booking, viewer, onChanged }: Props) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  if (booking.pricing_type !== 'estimated') return null;

  const estimate = formatPrice({ min: booking.price_iqd, max: booking.price_max_iqd }, t, language);
  const quote = booking.quote_iqd !== null ? formatIQD(booking.quote_iqd, t, language) : null;

  if (viewer === 'technician' && canSendQuote(booking)) {
    return <QuoteForm booking={booking} estimate={estimate} onSent={onChanged} />;
  }
  if (viewer === 'customer' && awaitsQuoteDecision(booking)) {
    return <QuoteDecision booking={booking} quote={quote!} estimate={estimate} onDone={onChanged} />;
  }

  // Everyone else: where the quote stands.
  return (
    <Card>
      <AppText variant="label" color="textMuted">
        {t('quotes.title')}
      </AppText>
      <AppText>{t('quotes.estimate', { price: estimate })}</AppText>
      {booking.quote_status === 'approved' ? (
        <AppText variant="heading" color="accentText">
          {t('quotes.approved', { price: quote })}
        </AppText>
      ) : booking.quote_status === 'sent' ? (
        <AppText>{t('quotes.waitingCustomer', { price: quote })}</AppText>
      ) : booking.quote_status === 'rejected' ? (
        <AppText color="textMuted">{t('quotes.rejected', { price: quote })}</AppText>
      ) : (
        <AppText color="textMuted">{t('quotes.notYet')}</AppText>
      )}
      {booking.quote_note ? <AppText color="textMuted">{booking.quote_note}</AppText> : null}
    </Card>
  );
}

function QuoteForm({ booking, estimate, onSent }: { booking: Booking; estimate: string; onSent: () => void }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { play } = useFeedback();
  const [amountText, setAmountText] = useState(booking.quote_iqd ? String(booking.quote_iqd) : '');
  const [note, setNote] = useState(booking.quote_note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; detail?: string } | null>(null);

  const onSend = async () => {
    const amount = parseAmount(toAsciiDigits(amountText));
    if (amount === null || amount < 1000 || amount > 100_000_000) return setError({ message: t('quotes.errors.amount') });
    setBusy(true);
    setError(null);
    try {
      await sendQuote(booking.id, amount, note.trim() || null);
      play('created');
      onSent();
    } catch (e) {
      play('error');
      logHandled('send_quote failed', e);
      const key = bookingErrorKey(e);
      setError({ message: key ? t(key) : friendlyError(e, t), detail: devErrorDetail(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <AppText variant="heading">{t('quotes.sendTitle')}</AppText>
      <AppText color="textMuted">{t('quotes.sendHint', { price: estimate })}</AppText>
      {booking.quote_status === 'sent' && booking.quote_iqd !== null ? (
        <AppText>{t('quotes.waitingCustomer', { price: formatIQD(booking.quote_iqd, t, language) })}</AppText>
      ) : null}
      <TextField
        label={t('quotes.amount')}
        value={amountText}
        onChangeText={setAmountText}
        keyboardType="number-pad"
        placeholder="50000"
        maxLength={12}
      />
      <TextField
        label={t('quotes.note')}
        placeholder={t('quotes.notePlaceholder')}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={500}
      />
      <FormError message={error?.message ?? null} detail={error?.detail} />
      <Button
        title={booking.quote_status === 'sent' ? t('quotes.update') : t('quotes.send')}
        onPress={onSend}
        loading={busy}
      />
    </Card>
  );
}

function QuoteDecision({
  booking,
  quote,
  estimate,
  onDone,
}: {
  booking: Booking;
  quote: string;
  estimate: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { play } = useFeedback();
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<{ message: string; detail?: string } | null>(null);

  const decide = async (approve: boolean) => {
    setBusy(approve ? 'approve' : 'reject');
    setError(null);
    try {
      await respondToQuote(booking.id, approve, null);
      play(approve ? 'success' : 'created');
      onDone();
    } catch (e) {
      play('error');
      logHandled('respond_to_quote failed', e);
      const key = bookingErrorKey(e);
      setError({ message: key ? t(key) : friendlyError(e, t), detail: devErrorDetail(e) });
      onDone(); // the quote may have changed meanwhile
    } finally {
      setBusy(null);
    }
  };

  const onReject = () =>
    Alert.alert(t('quotes.rejectTitle'), t('quotes.rejectMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('quotes.reject'), style: 'destructive', onPress: () => void decide(false) },
    ]);

  return (
    <Card variant="highlight">
      <AppText variant="label" color="onPrimary">
        {t('quotes.decideTitle')}
      </AppText>
      <AppText variant="display" color="onPrimary">
        {quote}
      </AppText>
      <AppText color="onPrimary">{t('quotes.estimate', { price: estimate })}</AppText>
      {booking.quote_note ? <AppText color="onPrimary">{booking.quote_note}</AppText> : null}
      <AppText variant="caption" color="onPrimary">
        {t('quotes.decideHint')}
      </AppText>
      <FormError message={error?.message ?? null} detail={error?.detail} />
      <Button title={t('quotes.approve')} variant="secondary" onPress={() => void decide(true)} loading={busy === 'approve'} disabled={!!busy} />
      <Button title={t('quotes.reject')} variant="ghost" onPress={onReject} loading={busy === 'reject'} disabled={!!busy} />
    </Card>
  );
}
