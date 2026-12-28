import React, { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';
import { Check } from 'lucide-react-native';
import LiquidGlassSurface from './LiquidGlassSurface';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { hapticSelection } from '../utils/haptics';

let NativeMenuView = null;
if (Platform.OS === 'ios') {
  try {
    NativeMenuView = requireNativeViewManager('CostNative', 'NativeMenuButtonView');
  } catch {
    NativeMenuView = null;
  }
}

// 液态玻璃下拉菜单按钮：
// - iOS：覆盖原生 UIButton(showsMenuAsPrimaryAction=true) + UIMenu，点击紧贴按钮下方/附近弹出系统原生液态玻璃菜单；
// - 降级：内置简洁液态玻璃列表弹窗。
export default function NativeMenuButton({
  items = [],
  menuTitle = '',
  multiSelect = false,
  onSelect,
  cornerRadius = 17,
  style,
  children,
}) {
  const { colors, isDark } = useTheme();
  const [fallbackOpen, setFallbackOpen] = useState(false);

  const itemsJson = useMemo(() => JSON.stringify(items), [items]);

  if (Platform.OS === 'ios' && NativeMenuView) {
    return (
      <View
        style={[
          styles.shadowWrap,
          { shadowColor: colors.shadow, shadowOpacity: isDark ? 0.28 : 0.10, borderRadius: cornerRadius },
          style,
        ]}
      >
        <LiquidGlassSurface cornerRadius={cornerRadius} isDark={isDark} interactive />
        <View pointerEvents="none" style={styles.content}>
          {children}
        </View>
        <NativeMenuView
          itemsJson={itemsJson}
          menuTitle={menuTitle}
          isDark={isDark}
          cornerRadius={cornerRadius}
          multiSelect={multiSelect}
          onSelect={(e) => {
            const id = e?.nativeEvent?.id;
            if (id !== undefined) {
              hapticSelection();
              onSelect?.(id);
            }
          }}
          style={[StyleSheet.absoluteFill, { borderRadius: cornerRadius }]}
        />
      </View>
    );
  }

  return (
    <>
      <Pressable
        onPress={() => {
          hapticSelection();
          setFallbackOpen(true);
        }}
        style={({ pressed }) => [
          styles.shadowWrap,
          {
            borderRadius: cornerRadius,
            backgroundColor: colors.glassFallback,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.borderStrong,
            opacity: pressed ? 0.85 : 1,
          },
          style,
        ]}
      >
        <View style={styles.content}>{children}</View>
      </Pressable>

      <Modal visible={fallbackOpen} transparent animationType="fade" onRequestClose={() => setFallbackOpen(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.scrim }]} onPress={() => setFallbackOpen(false)}>
          <View style={[styles.fallbackCard, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
            {menuTitle ? <Text style={[styles.fallbackTitle, { color: colors.textMuted }]}>{menuTitle}</Text> : null}
            <ScrollView style={{ maxHeight: 320 }}>
              {items.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    if (!multiSelect) setFallbackOpen(false);
                    onSelect?.(item.id);
                  }}
                  style={({ pressed }) => [
                    styles.fallbackRow,
                    { backgroundColor: pressed ? colors.sunken : (item.selected ? colors.accentSoft : 'transparent') },
                  ]}
                >
                  <Text style={[styles.fallbackRowText, { color: item.selected ? colors.accent : colors.textStrong, fontWeight: item.selected ? '600' : '500' }]}>
                    {item.title}
                  </Text>
                  {item.selected ? <NativeIcon name="checkmark" fallback={Check} size={15} color={colors.accent} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  shadowWrap: {
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 4,
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
  },
  fallbackCard: {
    width: '100%',
    maxWidth: 260,
    borderRadius: 20,
    padding: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fallbackTitle: {
    fontSize: 11.5,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  fallbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
  },
  fallbackRowText: {
    fontSize: 14,
  },
});
