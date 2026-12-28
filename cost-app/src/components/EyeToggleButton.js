import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { hapticLight } from '../utils/haptics';

// 极简柔和的睁眼 / 闭眼睫毛矢量图标（无液态玻璃底壳，金融类 App 轻量质感）
export function SleekEyeIcon({ hidden = false, size = 16, color = '#8E96A4' }) {
  if (hidden) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M3 10.2C5.6 14.8 8.7 16.4 12 16.4C15.3 16.4 18.4 14.8 21 10.2"
          stroke={color}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M12 16.5V19.6M7.4 15.3L5.8 18.1M16.6 15.3L18.2 18.1"
          stroke={color}
          strokeWidth={1.7}
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2.4 12C4.9 7.3 8.2 5.4 12 5.4C15.8 5.4 19.1 7.3 21.6 12C19.1 16.7 15.8 18.6 12 18.6C8.2 18.6 4.9 16.7 2.4 12Z"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle
        cx={12}
        cy={12}
        r={3.1}
        stroke={color}
        strokeWidth={1.75}
      />
    </Svg>
  );
}

export default function EyeToggleButton({ hidden, onPress, size = 16 }) {
  const { colors } = useTheme();
  return (
    <Pressable
      hitSlop={10}
      onPress={(e) => {
        hapticLight();
        onPress?.(e);
      }}
      style={({ pressed }) => [styles.btn, { opacity: pressed ? 0.45 : 0.9 }]}
    >
      <SleekEyeIcon hidden={hidden} size={size} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
