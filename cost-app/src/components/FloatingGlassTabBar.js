import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  runOnJS, useAnimatedStyle, useSharedValue, withSpring,
} from 'react-native-reanimated';
import { Home, PieChart } from 'lucide-react-native';
import LiquidGlassSurface from './LiquidGlassSurface';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { hapticSelection } from '../utils/haptics';
import { supportsNativeGlass } from '../utils/nativeBridge';

let NativeTabBarView = null;
if (Platform.OS === 'ios') {
  try {
    NativeTabBarView = requireNativeViewManager('CostNative', 'NativeTabBarView');
  } catch {
    NativeTabBarView = null;
  }
}

const BAR_WIDTH = 228;
const BAR_HEIGHT = 62;
const BAR_PAD = 5;
const PILL_SPRING = { damping: 22, stiffness: 280, mass: 0.72 };

const TABS = [
  { id: 'home', label: '记账', icon: 'house', selectedIcon: 'house.fill', fallback: Home },
  { id: 'stats', label: '统计', icon: 'chart.pie', selectedIcon: 'chart.pie.fill', fallback: PieChart },
];

// 底部悬浮液态玻璃图文导航胶囊：
// - Xcode 26 + iOS 26+：直接使用原生 UISegmentedControl 液态玻璃交互透镜（图标+文字上下排版 + 黑白高对比 + 柔和灰胶囊）；
// - Xcode 16 兼容构建或旧版系统：使用高透毛玻璃胶囊 + 120fps 跟手横滑同心选中胶囊。
export default function FloatingGlassTabBar({ activeTab, onSelectTab }) {
  const { colors, isDark } = useTheme();
  const isIOS = Platform.OS === 'ios';

  const currentIdx = activeTab === 'stats' ? 1 : 0;
  const [dragHoverIndex, setDragHoverIndex] = useState(null);

  const count = TABS.length;
  const pillWidth = (BAR_WIDTH - BAR_PAD * 2) / count;
  const maxPillX = Math.max(0, (count - 1) * pillWidth);

  const pillX = useSharedValue(currentIdx * pillWidth);
  const pillScale = useSharedValue(1);
  const activeIndex = useSharedValue(currentIdx);
  const isDragging = useSharedValue(false);
  const dragStartX = useSharedValue(0);
  const grabbedActive = useSharedValue(true);
  const hoverIndex = useSharedValue(currentIdx);
  const endedNormally = useSharedValue(false);

  useEffect(() => {
    activeIndex.value = currentIdx;
    setDragHoverIndex(null);
    if (!isDragging.value) {
      pillX.value = withSpring(currentIdx * pillWidth, PILL_SPRING);
    }
  }, [currentIdx, pillWidth, pillX, activeIndex, isDragging]);

  const onSelectRef = useRef(onSelectTab);
  onSelectRef.current = onSelectTab;
  const idxRef = useRef(currentIdx);
  idxRef.current = currentIdx;

  const handleHoverChange = useCallback((idx) => {
    setDragHoverIndex(idx);
    hapticSelection();
  }, []);

  const handleClearHover = useCallback(() => {
    setDragHoverIndex(null);
  }, []);

  const commitIndex = useCallback((idx) => {
    setDragHoverIndex(null);
    const target = TABS[idx];
    if (!target) return;
    if (idx !== idxRef.current) {
      hapticSelection();
      onSelectRef.current?.(target.id);
    }
  }, []);

  const panGesture = useMemo(() => (
    Gesture.Pan()
      .activeOffsetX([-5, 5])
      .onStart((e) => {
        'worklet';
        isDragging.value = true;
        endedNormally.value = false;
        const curX = activeIndex.value * pillWidth;
        const inside = e.x >= BAR_PAD + curX && e.x <= BAR_PAD + curX + pillWidth;
        grabbedActive.value = inside;
        dragStartX.value = curX;
        hoverIndex.value = activeIndex.value;
        pillScale.value = withSpring(1.04, { damping: 18, stiffness: 360, mass: 0.6 });
        if (!inside) {
          const centered = Math.max(0, Math.min(maxPillX, e.x - BAR_PAD - pillWidth / 2));
          pillX.value = centered;
          const idx = Math.max(0, Math.min(count - 1, Math.round(centered / pillWidth)));
          if (idx !== hoverIndex.value) {
            hoverIndex.value = idx;
            runOnJS(handleHoverChange)(idx);
          }
        }
      })
      .onUpdate((e) => {
        'worklet';
        const raw = grabbedActive.value
          ? dragStartX.value + e.translationX
          : e.x - BAR_PAD - pillWidth / 2;
        let nextX = raw;
        if (raw < 0) nextX = Math.max(-6, raw * 0.18);
        else if (raw > maxPillX) nextX = Math.min(maxPillX + 6, maxPillX + (raw - maxPillX) * 0.18);
        pillX.value = nextX;

        const clamped = Math.max(0, Math.min(maxPillX, nextX));
        const idx = Math.max(0, Math.min(count - 1, Math.round(clamped / pillWidth)));
        if (idx !== hoverIndex.value) {
          hoverIndex.value = idx;
          runOnJS(handleHoverChange)(idx);
        }
      })
      .onEnd((e) => {
        'worklet';
        endedNormally.value = true;
        const clamped = Math.max(0, Math.min(maxPillX, pillX.value));
        let targetIdx;
        if (Math.abs(e.velocityX) > 320) {
          const dir = e.velocityX > 0 ? 1 : -1;
          targetIdx = Math.max(0, Math.min(count - 1, activeIndex.value + dir));
        } else {
          targetIdx = Math.max(0, Math.min(count - 1, Math.round(clamped / pillWidth)));
        }
        pillX.value = withSpring(targetIdx * pillWidth, { ...PILL_SPRING, velocity: e.velocityX });
        pillScale.value = withSpring(1, { damping: 20, stiffness: 320, mass: 0.7 });
        runOnJS(commitIndex)(targetIdx);
      })
      .onFinalize(() => {
        'worklet';
        isDragging.value = false;
        pillScale.value = withSpring(1, { damping: 20, stiffness: 320, mass: 0.7 });
        if (!endedNormally.value) {
          pillX.value = withSpring(activeIndex.value * pillWidth, PILL_SPRING);
          runOnJS(handleClearHover)();
        }
      })
  ), [
    count, pillWidth, maxPillX, pillX, pillScale, activeIndex,
    isDragging, dragStartX, grabbedActive, hoverIndex, endedNormally,
    handleHoverChange, handleClearHover, commitIndex,
  ]);

  const pillAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: pillX.value },
      { scale: pillScale.value },
    ],
  }));

  const activeInk = isDark ? '#FFFFFF' : '#111318';
  const inactiveIcon = isDark ? '#8E96A6' : '#8A909B';
  const inactiveLabel = isDark ? '#C8CFDC' : '#22262E';
  const pillBg = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,20,30,0.085)';

  // iOS 26 原生液态玻璃交互透镜路径（macos-26 编译生效）
  if (supportsNativeGlass && NativeTabBarView) {
    return (
      <View
        style={[
          styles.shadowWrap,
          {
            shadowColor: colors.shadow,
            shadowOpacity: isDark ? 0.28 : 0.11,
          },
        ]}
      >
        <NativeTabBarView
          titles={TABS.map((t) => t.label)}
          icons={TABS.map((t) => t.icon)}
          selectedIcons={TABS.map((t) => t.selectedIcon)}
          selectedIndex={currentIdx}
          isDark={isDark}
          activeColor={activeInk}
          inactiveColor={inactiveIcon}
          inactiveLabelColor={inactiveLabel}
          onValueChange={(e) => {
            const idx = e?.nativeEvent?.index;
            if (typeof idx === 'number') commitIndex(idx);
          }}
          style={styles.nativeBar}
        />
      </View>
    );
  }

  const displayIndex = dragHoverIndex !== null ? dragHoverIndex : currentIdx;

  return (
    <View
      style={[
        styles.shadowWrap,
        {
          shadowColor: colors.shadow,
          shadowOpacity: isDark ? 0.28 : 0.11,
        },
      ]}
    >
      <GestureDetector gesture={panGesture}>
        <View
          style={[
            styles.bar,
            !isIOS && {
              overflow: 'hidden',
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.borderStrong,
            },
          ]}
        >
          <LiquidGlassSurface cornerRadius={BAR_HEIGHT / 2} isDark={isDark} interactive />

          <Reanimated.View
            pointerEvents="none"
            style={[
              styles.activePill,
              { width: pillWidth, backgroundColor: pillBg },
              pillAnimStyle,
            ]}
          />

          {TABS.map((tab, idx) => {
            const focused = currentIdx === idx;
            const highlighted = displayIndex === idx;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="button"
                accessibilityState={focused ? { selected: true } : {}}
                delayPressIn={0}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                onPress={() => commitIndex(idx)}
                style={({ pressed }) => [styles.item, pressed && !focused && { opacity: 0.6 }]}
              >
                <NativeIcon
                  name={highlighted ? tab.selectedIcon : tab.icon}
                  fallback={tab.fallback}
                  size={21}
                  weight={highlighted ? 'semibold' : 'medium'}
                  color={highlighted ? activeInk : inactiveIcon}
                />
                <Text
                  style={[
                    styles.label,
                    {
                      color: highlighted ? activeInk : inactiveLabel,
                      fontWeight: highlighted ? '600' : '500',
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  shadowWrap: {
    width: BAR_WIDTH,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 22,
    elevation: 9,
  },
  nativeBar: {
    width: BAR_WIDTH,
    height: BAR_HEIGHT,
  },
  bar: {
    width: BAR_WIDTH,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    padding: BAR_PAD,
    flexDirection: 'row',
    alignItems: 'center',
  },
  activePill: {
    position: 'absolute',
    left: BAR_PAD,
    top: BAR_PAD,
    bottom: BAR_PAD,
    borderRadius: (BAR_HEIGHT - BAR_PAD * 2) / 2,
  },
  item: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    zIndex: 1,
  },
  label: {
    fontSize: 11,
    lineHeight: 13,
  },
});
