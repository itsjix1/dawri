import { Link, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { AuthHeader } from '@/components/auth-header';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { authErrorMessage } from '@/features/auth/errors';
import { isValidEmail, isValidPassword } from '@/features/auth/validation';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing } from '@/theme';

type FieldErrors = { fullName?: string; email?: string; password?: string };

export default function SignUpScreen() {
  const { t } = useTranslation();
  const { signUp } = useAuth();
  const { language } = useLanguage();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validate = (): boolean => {
    const next: FieldErrors = {};
    if (!fullName.trim()) next.fullName = t('auth.errors.nameRequired');
    if (!isValidEmail(email)) next.email = t('auth.errors.emailInvalid');
    if (!isValidPassword(password)) next.password = t('auth.errors.passwordShort');
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = async () => {
    setFormError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const { needsConfirmation } = await signUp({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        language,
      });
      if (needsConfirmation) {
        router.replace({ pathname: '/sign-in', params: { confirm: '1' } });
      }
      // Otherwise we're logged in already and the root layout switches to the app.
    } catch (e) {
      setFormError(authErrorMessage(e, t));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <AuthHeader title={t('auth.createTitle')} />

      <TextField
        label={t('auth.fullName')}
        value={fullName}
        onChangeText={setFullName}
        error={errors.fullName}
        autoComplete="name"
        textContentType="name"
      />
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={onSubmit}
      />

      {formError ? <AppText color="danger">{formError}</AppText> : null}

      <Button title={t('auth.signUp')} onPress={onSubmit} loading={submitting} />

      <View style={styles.footer}>
        <AppText color="textMuted">{t('auth.haveAccount')}</AppText>
        <Link href="/sign-in" replace>
          <AppText variant="label" color="accentText">
            {t('auth.signIn')}
          </AppText>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
});
