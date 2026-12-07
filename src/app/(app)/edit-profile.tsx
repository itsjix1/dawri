import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useAuth } from '@/providers/auth-provider';

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const { profile, updateProfile } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    setFormError(null);
    if (!fullName.trim()) {
      setNameError(t('auth.errors.nameRequired'));
      return;
    }
    setNameError(null);
    setSaving(true);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        city: city.trim() || null,
      });
      router.back();
    } catch (e) {
      setFormError((e as Error).message || t('common.error'));
      setSaving(false);
    }
  };

  return (
    <Screen edges={['bottom']}>
      <TextField
        label={t('profile.fullName')}
        value={fullName}
        onChangeText={setFullName}
        error={nameError}
        maxLength={100}
      />
      <TextField
        label={t('profile.phone')}
        value={phone}
        onChangeText={setPhone}
        placeholder={t('profile.phonePlaceholder')}
        keyboardType="phone-pad"
        maxLength={20}
      />
      <TextField
        label={t('profile.city')}
        value={city}
        onChangeText={setCity}
        placeholder={t('profile.cityPlaceholder')}
        maxLength={60}
      />
      {formError ? <AppText color="danger">{formError}</AppText> : null}
      <Button title={t('common.save')} onPress={onSave} loading={saving} />
    </Screen>
  );
}
