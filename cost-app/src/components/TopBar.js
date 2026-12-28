import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react-native';
import GlassButton from './GlassButton';
import NativeMenuButton from './NativeMenuButton';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { currentMonthStr, shiftMonthStr } from '../utils/format';
import { hapticLight } from '../utils/haptics';

// 顶部栏：中间槽使用绝对居中定位，确保无论左右按钮宽窄如何，居中分段器与标题严格水平居中
export function TopBar({ left, center, right }) {
  const insets = useSafeAreaInsets();
  const topPad = Math.max(10, insets.top + 4);

  return (
    <View style={[styles.bar, { paddingTop: topPad }]}>
      <View style={styles.sideLeft}>{left}</View>
      <View pointerEvents="box-none" style={[styles.centerWrap, { top: topPad }]}>
        {center}
      </View>
      <View style={styles.sideRight}>{right}</View>
    </View>
  );
}

// 左上角蓝色圆形「我」头像按钮（延续印记风格，无光晕）
export function ProfileAvatarButton({ onPress }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        hapticLight();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.avatar,
        { backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={styles.avatarText}>我</Text>
    </Pressable>
  );
}

// 液态玻璃返回按钮
export function BackGlassButton({ onPress }) {
  const { colors } = useTheme();
  return (
    <GlassButton
      onPress={onPress}
      cornerRadius={18}
      style={styles.backBtn}
      contentStyle={styles.backBtn}
    >
      <NativeIcon name="chevron.left" fallback={ChevronLeft} size={18} color={colors.textStrong} />
    </GlassButton>
  );
}

// 右上角纯净账本切换胶囊（原生 UIMenu 紧贴按钮下方弹出，不含重复的账本管理项）
export function LedgerDropdownButton() {
  const { colors } = useTheme();
  const { state, activeLedger, setActiveLedger } = useCost();

  const items = useMemo(() => [
    {
      id: 'all',
      title: '全部账本',
      symbol: 'books.vertical',
      selected: activeLedger === 'all',
    },
    ...state.ledgers.map((l) => ({
      id: l.id,
      title: l.name,
      symbol: 'book.closed',
      selected: activeLedger === l.id,
    })),
  ], [state.ledgers, activeLedger]);

  const currentLabel = activeLedger === 'all'
    ? '全部账本'
    : (state.ledgers.find((l) => l.id === activeLedger)?.name || state.ledgers[0]?.name || '总账本');

  return (
    <NativeMenuButton
      items={items}
      onSelect={setActiveLedger}
      cornerRadius={17}
      style={styles.ledgerBtn}
    >
      <Text style={[styles.ledgerText, { color: colors.textStrong }]} numberOfLines={1}>
        {currentLabel}
      </Text>
      <NativeIcon name="chevron.down" fallback={ChevronDown} size={12} color={colors.textSecondary} />
    </NativeMenuButton>
  );
}

// 液态玻璃月份步进器
export function MonthStepper({ ym, onChange }) {
  const { colors } = useTheme();
  const [y, m] = ym.split('-').map(Number);
  const curY = Number(currentMonthStr().slice(0, 4));
  const label = y === curY ? `${m}月` : `${y}年${m}月`;

  return (
    <View style={styles.stepperWrap}>
      <GlassButton
        onPress={() => onChange?.(shiftMonthStr(ym, -1))}
        cornerRadius={15}
        style={styles.stepCircle}
        contentStyle={styles.stepCircle}
      >
        <NativeIcon name="chevron.left" fallback={ChevronLeft} size={14} color={colors.textStrong} />
      </GlassButton>
      <Text style={[styles.stepLabel, { color: colors.textStrong }]}>{label}</Text>
      <GlassButton
        onPress={() => onChange?.(shiftMonthStr(ym, 1))}
        cornerRadius={15}
        style={styles.stepCircle}
        contentStyle={styles.stepCircle}
      >
        <NativeIcon name="chevron.right" fallback={ChevronRight} size={14} color={colors.textStrong} />
      </GlassButton>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
    minHeight: 50,
  },
  sideLeft: {
    minWidth: 40,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  sideRight: {
    minWidth: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 2,
  },
  centerWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  backBtn: {
    width: 36,
    height: 36,
  },
  ledgerBtn: {
    height: 34,
    paddingHorizontal: 11,
    maxWidth: 116,
  },
  ledgerText: {
    fontSize: 12.5,
    fontWeight: '600',
    marginRight: 3,
    maxWidth: 78,
  },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepCircle: {
    width: 30,
    height: 30,
  },
  stepLabel: {
    fontSize: 14,
    fontWeight: '600',
    minWidth: 44,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
