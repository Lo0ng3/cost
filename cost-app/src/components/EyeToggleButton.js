import React from 'react';
import { StyleSheet } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import GlassButton from './GlassButton';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';

export default function EyeToggleButton({ hidden, onPress, size = 26 }) {
  const { colors } = useTheme();
  return (
    <GlassButton
      onPress={onPress}
      cornerRadius={size / 2}
      style={{ width: size, height: size }}
      contentStyle={{ width: size, height: size }}
    >
      <NativeIcon
        name={hidden ? 'eye.slash' : 'eye'}
        fallback={hidden ? EyeOff : Eye}
        size={13}
        color={colors.textSecondary}
      />
    </GlassButton>
  );
}
