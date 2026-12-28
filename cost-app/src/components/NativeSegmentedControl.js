import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeProvider';
import { hapticSelection } from '../utils/haptics';

let NativeSegView = null;
if (Platform.OS === 'ios') {
  try {
    NativeSegView = requireNativeViewManager('CostNative', 'NativeSegmentedControlView');
  } catch {
    NativeSegView = null;
  }
}

const SPRING = { damping: 22, stiffness: 300, mass: 0.7 };

export default function NativeSegmentedControl({ segments, selectedIndex, onChange, style }) {
  const { colors, isDark } = useTheme();
  const [width, setWidth] = useState(0);
  const tx = useSharedValue(0);

  const count = Math.max(1, segments.length);
  const segW = width > 0 ? (width - 6) / count : 0;

  useEffect(() => {
    if (segW > 0) {
      tx.value = withSpring(selectedIndex * segW, SPRING);
    }
  }, [selectedIndex, segW, tx]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }],
  }));

  if (Platform.OS === 'ios' && NativeSegView) {
    return (
      <NativeSegView
        segments={segments}
        selectedIndex={selectedIndex}
        isDark={isDark}
        onValueChange={(e) => {
          const idx = e?.nativeEvent?.index;
          if (typeof idx === 'number' && idx !== selectedIndex) {
            hapticSelection();
            onChange?.(idx);
          }
        }}
        style={[{ height: 32 }, style]}
      />
    );
  }

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.track,
        { backgroundColor: colors.fill, borderColor: colors.borderStrong },
        style,
      ]}
    >
      {segW > 0 && (
        <Reanimated.View
          style={[
            styles.thumb,
            { width: segW, backgroundColor: colors.card },
            thumbStyle,
          ]}
        />
      )}
      {segments.map((label, idx) => {
        const active = idx === selectedIndex;
        return (
          <Pressable
            key={label}
            onPress={() => {
              if (!active) {
                hapticSelection();
                onChange?.(idx);
              }
            }}
            style={styles.btn}
          >
            <Text style={[styles.label, { color: active ? colors.textStrong : colors.textSecondary, fontWeight: active ? '600' : '500' }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 32,
    borderRadius: 16,
    padding: 3,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  thumb: {
    position: 'absolute',
    left: 3,
    top: 3,
    bottom: 3,
    borderRadius: 13,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  btn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  label: {
    fontSize: 12.5,
  },
});
