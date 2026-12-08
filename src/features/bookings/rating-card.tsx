import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { StarRating } from '@/components/star-rating';
import { TextField } from '@/components/text-field';
import { friendlyError } from '@/lib/errors';
import { useFeedback } from '@/providers/feedback-provider';
import { spacing } from '@/theme';

import { rateBooking } from './api';
import { bookingErrorKey } from './rules';
import type { Rating } from './types';

/** Customer, finished job: rate it once, or see the rating already given. */
export function RatingCard({
  bookingId,
  technicianName,
  rating,
  onRated,
}: {
  bookingId: string;
  technicianName: string;
  rating: Rating | null;
  onRated: () => void;
}) {
  const { t } = useTranslation();
  const { play } = useFeedback();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (rating) {
    return (
      <Card>
        <AppText variant="label" color="textMuted">
          {t('ratings.yourRating')}
        </AppText>
        <StarRating value={rating.stars} size={24} />
        {rating.comment ? <AppText>{rating.comment}</AppText> : null}
      </Card>
    );
  }

  const onSubmit = async () => {
    if (stars < 1) {
      setError(t('ratings.errors.pickStars'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await rateBooking(bookingId, stars, comment.trim() || null);
      play('success');
      onRated();
    } catch (e) {
      play('error');
      const key = bookingErrorKey(e);
      setError(key ? t(key) : friendlyError(e, t));
      setSaving(false);
    }
  };

  return (
    <Card>
      <AppText variant="heading">{t('ratings.title', { name: technicianName })}</AppText>
      <AppText color="textMuted">{t('ratings.message')}</AppText>
      <View style={styles.stars}>
        <StarRating value={stars} onChange={setStars} size={36} />
      </View>
      <TextField
        label={t('ratings.comment')}
        placeholder={t('ratings.commentPlaceholder')}
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={500}
      />
      {error ? (
        <AppText color="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
      <Button title={t('ratings.submit')} onPress={onSubmit} loading={saving} />
    </Card>
  );
}

const styles = StyleSheet.create({
  stars: { alignItems: 'center', paddingVertical: spacing.sm },
});
