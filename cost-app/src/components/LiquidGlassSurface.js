import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';
import { BlurView } from 'expo-blur';

let NativeLiquidGlassView = null;
if (Platform.OS === 'ios') {
  try {
    NativeLiquidGlassView = requireNativeViewManager('CostNative', 'LiquidGlassView');
  } catch {
    NativeLiquidGlassView = null;
  }
}

// 液态玻璃背景层（仅用于交互按钮、导航胶囊、二级弹窗，不用于记录列表）
export default function LiquidGlassSurface({ cornerRadius = 24, isDark = false, interactive = true, style }) {
  if (Platform.OS === 'ios') {
    if (NativeLiquidGlassView) {
      return (
        <NativeLiquidGlassView
          pointerEvents="none"
          cornerRadius={cornerRadius}
          isDark={isDark}
          interactive={interactive}
          style={[StyleSheet.absoluteFill, style]}
        />
      );
    }
    return (
      <BlurView
        pointerEvents="none"
        tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
        intensity={isDark ? 68 : 78}
        style={[StyleSheet.absoluteFill, { borderRadius: cornerRadius, overflow: 'hidden' }, style]}
      />
    );
  }
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: cornerRadius,
          backgroundColor: isDark ? 'rgba(30,35,46,0.92)' : 'rgba(255,255,255,0.92)',
        },
        style,
      ]}
    />
  );
}
