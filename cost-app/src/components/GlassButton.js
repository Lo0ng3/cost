import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import LiquidGlassSurface from './LiquidGlassSurface';
import { useTheme } from '../theme/ThemeProvider';
import { hapticLight } from '../utils/haptics';

const SPRING = { damping: 18, stiffness: 360, mass: 0.6 };

// 液态玻璃交互按钮（带自然弹簧按压缩放，无光晕）
export default function GlassButton({
  onPress,
  onLongPress,
  cornerRadius = 18,
  style,
  contentStyle,
  disabled = false,
  haptic = true,
  children,
}) {
  const { colors, isDark } = useTheme();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Reanimated.View
      style={[
        styles.shadowWrap,
        {
          borderRadius: cornerRadius,
          shadowColor: colors.shadow,
          shadowOpacity: isDark ? 0.28 : 0.09,
        },
        animStyle,
        style,
      ]}
    >
      <Pressable
        disabled={disabled}
        onPressIn={() => { scale.value = withSpring(0.94, SPRING); }}
        onPressOut={() => { scale.value = withSpring(1, SPRING); }}
        onPress={(e) => {
          if (haptic) hapticLight();
          onPress?.(e);
        }}
        onLongPress={onLongPress}
        style={[
          styles.pressable,
          { borderRadius: cornerRadius },
          Platform.OS !== 'ios' && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
          contentStyle,
        ]}
      >
        <LiquidGlassSurface cornerRadius={cornerRadius} isDark={isDark} interactive />
        <View style={styles.inner}>{children}</View>
      </Pressable>
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  shadowWrap: {
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 4,
  },
  pressable: {
    overflow: Platform.OS === 'ios' ? 'visible' : 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
});
