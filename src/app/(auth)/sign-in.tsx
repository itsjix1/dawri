import { Link, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { AuthHeader } from '@/components/auth-header';
import { Button } from '@/components/button';
import { GoogleButton } from '@/components/google-button';
import { OrDivider } from '@/components/or-divider';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { authErrorMessage } from '@/features/auth/errors';
import { useGoogleSignIn } from '@/features/auth/use-google-sign-in';
import { isValidEmail } from '@/features/auth/validation';
import { useAuth } from '@/providers/auth-provider';
import { spacing } from '@/theme';

export default function SignInScreen() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  // Set by the sign-up screen when the user still has to confirm their email.
  const { confirm } = useLocalSearchParams<{ confirm?: string }>();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const google = useGoogleSignIn(() => setFormError(null));

  const onSubmit = async () => {
    setFormError(null);
    if (!isValidEmail(email)) {
      setEmailError(t('auth.errors.emailInvalid'));
      return;
    }
    setEmailError(null);
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
      // No navigation needed: the root layout sees the new session and shows the app.
    } catch (e) {
      setFormError(authErrorMessage(e, t));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <AuthHeader title={t('auth.welcomeBack')} />

      {confirm ? (
        <Card>
          <AppText color="success">{t('auth.checkEmail')}</AppText>
        </Card>
      ) : null}

      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        error={emailError}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={onSubmit}
      />

      <Button
        title={t('auth.signIn')}
        onPress={onSubmit}
        loading={submitting}
        disabled={google.loading}
      />

      <OrDivider />
      <GoogleButton onPress={google.start} loading={google.loading} disabled={submitting} />

      {formError || google.error ? (
        <AppText color="danger" style={styles.center}>
          {formError ?? google.error}
        </AppText>
      ) : null}

      <View style={styles.footer}>
        <AppText color="textMuted">{t('auth.noAccount')}</AppText>
        <Link href="/sign-up" replace>
          <AppText variant="label" color="accentText">
            {t('auth.signUp')}
          </AppText>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
});
