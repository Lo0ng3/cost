import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';
import { ChevronDown } from 'lucide-react-native';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { hapticSelection } from '../utils/haptics';

let NativeMonthPickerView = null;
if (Platform.OS === 'ios') {
  try {
    NativeMonthPickerView = requireNativeViewManager('CostNative', 'NativeMonthPickerView');
  } catch {
    NativeMonthPickerView = null;
  }
}

// 印记同款原生锚定年月/年份滚轮选择器（mode: 'month' | 'year'）
export default function NativePeriodPicker({
  mode = 'month',
  year,
  month = 1,
  minYear = 2020,
  maxYear = 2032,
  onChange,
  style,
}) {
  const { colors, isDark } = useTheme();
  const [open, setOpen] = useState(false);

  if (Platform.OS === 'ios' && NativeMonthPickerView) {
    return (
      <NativeMonthPickerView
        mode={mode}
        minYear={minYear}
        maxYear={maxYear}
        year={year}
        month={month}
        isDark={isDark}
        onChange={(e) => {
          const y = e?.nativeEvent?.year;
          const m = e?.nativeEvent?.month;
          if (typeof y === 'number') {
            hapticSelection();
            onChange?.({ year: y, month: typeof m === 'number' ? m : month });
          }
        }}
        style={[{ height: 34, minWidth: mode === 'year' ? 92 : 132 }, style]}
      />
    );
  }

  const years = [];
  for (let y = maxYear; y >= minYear; y--) years.push(y);

  return (
    <>
      <Pressable
        onPress={() => {
          hapticSelection();
          setOpen(true);
        }}
        style={[styles.fallbackBtn, style]}
      >
        <Text style={[styles.fallbackLabel, { color: colors.textStrong }]}>
          {mode === 'year' ? `${year}年` : `${year}年${month}月`}
        </Text>
        <NativeIcon name="chevron.down" fallback={ChevronDown} size={13} color={colors.textMuted} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.scrim }]} onPress={() => setOpen(false)}>
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.yearStrip}>
              {years.map((y) => {
                const sel = y === year;
                return (
                  <Pressable
                    key={y}
                    onPress={() => {
                      hapticSelection();
                      onChange?.({ year: y, month });
                      if (mode === 'year') setOpen(false);
                    }}
                    style={[styles.chip, { backgroundColor: sel ? colors.accentSoft : colors.sunken }]}
                  >
                    <Text style={{ fontSize: 13.5, fontWeight: sel ? '700' : '500', color: sel ? colors.accent : colors.textStrong }}>
                      {y}年
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {mode !== 'year' ? (
              <View style={styles.monthGrid}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                  const sel = m === month;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => {
                        hapticSelection();
                        onChange?.({ year, month: m });
                        setOpen(false);
                      }}
                      style={[styles.monthCell, { backgroundColor: sel ? colors.accent : colors.sunken }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '600', color: sel ? '#FFFFFF' : colors.textStrong }}>
                        {m}月
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fallbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
  },
  fallbackLabel: {
    fontSize: 17,
    fontWeight: '700',
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  card: {
    width: '100%',
    maxWidth: 300,
    borderRadius: 20,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  yearStrip: {
    gap: 8,
    paddingBottom: 10,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 11,
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  monthCell: {
    width: '22%',
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
