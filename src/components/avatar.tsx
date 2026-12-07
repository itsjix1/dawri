import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, useTheme } from '@/theme';

import { AppText } from './app-text';

type Props = {
  name: string;
  url?: string | null;
  size?: number;
};

/** Round profile picture. Falls back to the first letter of the name on a sand circle. */
export function Avatar({ name, url, size = 56 }: Props) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const circle = { width: size, height: size, borderRadius: radius.pill };

  if (url && !failed) {
    return (
      <Image
        source={{ uri: url }}
        style={[circle, { backgroundColor: colors.surfaceMuted }]}
        onError={() => setFailed(true)}
        accessible={false}
      />
    );
  }

  return (
    <View style={[circle, styles.center, { backgroundColor: colors.primary }]}>
      <AppText variant="heading" color="onPrimary" style={{ fontSize: size * 0.42, lineHeight: size * 0.5 }}>
        {name.trim().charAt(0).toUpperCase() || '?'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
