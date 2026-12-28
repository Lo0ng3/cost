import React from 'react';
import { Platform } from 'react-native';

let SymbolView = null;
if (Platform.OS === 'ios') {
  try {
    SymbolView = require('expo-symbols').SymbolView;
  } catch {
    SymbolView = null;
  }
}

export default function NativeIcon({
  name,
  fallback: Fallback,
  size = 18,
  color,
  weight = 'medium',
  style,
}) {
  if (Platform.OS === 'ios' && SymbolView && name) {
    return (
      <SymbolView
        name={name}
        size={size}
        tintColor={color}
        weight={weight}
        resizeMode="scaleAspectFit"
        style={[{ width: size, height: size }, style]}
      />
    );
  }
  if (!Fallback) return null;
  return <Fallback size={size} color={color} strokeWidth={2} style={style} />;
}
