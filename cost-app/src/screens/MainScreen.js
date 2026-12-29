import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Keyboard, Pressable, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  Easing, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import HomeTab from './HomeTab';
import StatsTab from './StatsTab';
import ProfileScreen from './ProfileScreen';
import BottomDock from '../components/BottomDock';
import ManualEntrySheet from '../components/ManualEntrySheet';
import AiConfirmSheet from '../components/AiConfirmSheet';
import { TxEditSheet } from '../components/TxEditSheet';
import LiquidGlassSurface from '../components/LiquidGlassSurface';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { parseBookkeeping } from '../utils/aiParser';
import { currentMonthStr, todayStr } from '../utils/format';

const SIDEBAR_SPRING = { stiffness: 230, damping: 24, mass: 0.7 };

export default function MainScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const { state, activeLedger } = useCost();
  const { width: winW } = useWindowDimensions();

  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'stats'
  const [homeMonth, setHomeMonth] = useState(currentMonthStr());
  const [statsMonth, setStatsMonth] = useState(currentMonthStr());
  const [dockExpanded, setDockExpanded] = useState(false);

  // 「我的」从左侧展开（延续印记左滑展开 + 120fps 跟手左滑/左边缘右滑关闭）
  // 滑动期间严格拦截内部内容点击，防止左滑关抽屉时误触资产负债/账本管理/分类管理等行
  const [profileOpen, setProfileOpen] = useState(false);
  const blockProfileTapUntilRef = useRef(0);
  const sidebarWidthSV = useSharedValue(winW);
  const sidebarX = useSharedValue(-winW);
  const sidebarOverlayOpacity = useSharedValue(0);
  const sidebarLeftEdge = useSharedValue(false);
  const sidebarDragging = useSharedValue(false);
  const sidebarDismissed = useSharedValue(false);

  const markProfileSwiping = useCallback(() => {
    blockProfileTapUntilRef.current = Date.now() + 650;
  }, []);

  const isProfileSwipeBlocked = useCallback(() => (
    Date.now() < blockProfileTapUntilRef.current
  ), []);

  useEffect(() => {
    sidebarWidthSV.value = winW;
    if (!profileOpen) sidebarX.value = -winW;
  }, [winW, profileOpen, sidebarWidthSV, sidebarX]);

  const finishProfileClose = useCallback(() => {
    blockProfileTapUntilRef.current = Date.now() + 650;
    setProfileOpen(false);
  }, []);

  const toggleProfile = useCallback((open) => {
    if (open) {
      Keyboard.dismiss();
      setDockExpanded(false);
      blockProfileTapUntilRef.current = 0;
      if (sidebarX.value > 0) sidebarX.value = -sidebarWidthSV.value;
    }
    setProfileOpen(open);
    sidebarX.value = withSpring(open ? 0 : -sidebarWidthSV.value, SIDEBAR_SPRING);
    sidebarOverlayOpacity.value = withTiming(open ? 1 : 0, { duration: 150 });
  }, [sidebarX, sidebarWidthSV, sidebarOverlayOpacity]);

  const sidebarPanGesture = useMemo(() => (
    Gesture.Pan()
      .enabled(profileOpen)
      .activeOffsetX([-8, 8])
      .failOffsetY([-12, 12])
      .onBegin((e) => {
        'worklet';
        sidebarLeftEdge.value = e.x <= 40;
        sidebarDragging.value = false;
        sidebarDismissed.value = false;
      })
      .onStart(() => {
        'worklet';
        sidebarDragging.value = true;
        runOnJS(markProfileSwiping)();
      })
      .onUpdate((e) => {
        'worklet';
        const w = sidebarWidthSV.value;
        if (e.translationX < 0) {
          const tx = Math.max(-w, Math.min(0, e.translationX));
          sidebarX.value = tx;
          sidebarOverlayOpacity.value = Math.max(0, 1 + tx / w);
        } else if (sidebarLeftEdge.value && e.translationX > 0) {
          const tx = Math.min(w, Math.max(0, e.translationX));
          sidebarX.value = tx;
          sidebarOverlayOpacity.value = Math.max(0, 1 - tx / w);
        } else {
          sidebarX.value = 0;
          sidebarOverlayOpacity.value = 1;
        }
      })
      .onEnd((e) => {
        'worklet';
        runOnJS(markProfileSwiping)();
        const w = sidebarWidthSV.value;
        const curX = sidebarX.value;
        if (curX < 0 && (curX < -w * 0.20 || e.velocityX < -380)) {
          sidebarDismissed.value = true;
          sidebarX.value = withSpring(-w, { stiffness: 260, damping: 26, mass: 0.65, velocity: e.velocityX });
          sidebarOverlayOpacity.value = withTiming(0, { duration: 150 });
          runOnJS(finishProfileClose)();
          return;
        }
        if (curX > 0 && (curX > w * 0.20 || e.velocityX > 380)) {
          sidebarDismissed.value = true;
          sidebarX.value = withTiming(w, { duration: 180, easing: Easing.out(Easing.cubic) }, (finished) => {
            if (finished) sidebarX.value = -w;
          });
          sidebarOverlayOpacity.value = withTiming(0, { duration: 150 });
          runOnJS(finishProfileClose)();
          return;
        }
        sidebarX.value = withSpring(0, SIDEBAR_SPRING);
        sidebarOverlayOpacity.value = withTiming(1, { duration: 120 });
      })
      .onFinalize(() => {
        'worklet';
        const wasDragging = sidebarDragging.value;
        sidebarDragging.value = false;
        if (wasDragging) {
          runOnJS(markProfileSwiping)();
        }
        if (wasDragging && !sidebarDismissed.value && sidebarX.value !== 0) {
          sidebarX.value = withSpring(0, SIDEBAR_SPRING);
          sidebarOverlayOpacity.value = withTiming(1, { duration: 120 });
        }
      })
  ), [
    profileOpen, sidebarLeftEdge, sidebarDragging, sidebarDismissed, sidebarWidthSV,
    sidebarX, sidebarOverlayOpacity, markProfileSwiping, finishProfileClose,
  ]);

  const sidebarOverlayStyle = useAnimatedStyle(() => ({
    opacity: sidebarOverlayOpacity.value,
  }));

  const sidebarAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: sidebarX.value }],
  }));

  const [manualVisible, setManualVisible] = useState(false);
  const [manualMode, setManualMode] = useState('expense');

  const [aiLoading, setAiLoading] = useState(false);
  const [aiConfirm, setAiConfirm] = useState({ visible: false, sourceText: '', drafts: [] });
  const [editingTx, setEditingTx] = useState(null);

  // 首次导入数据时，若当前月无记录则自动定位到最新一条记录所在月份
  const prevCountRef = useRef(0);
  useEffect(() => {
    const count = state.transactions.length;
    if (prevCountRef.current === 0 && count > 0) {
      const hasCurrent = state.transactions.some((t) => t.date?.startsWith(homeMonth));
      if (!hasCurrent) {
        let latest = '';
        for (const t of state.transactions) {
          if (t.date && t.date > latest) latest = t.date;
        }
        if (latest.length >= 7) {
          const ym = latest.slice(0, 7);
          setHomeMonth(ym);
          setStatsMonth(ym);
        }
      }
    }
    prevCountRef.current = count;
  }, [state.transactions, homeMonth]);

  const handleOpenManual = useCallback((mode = 'expense') => {
    setManualMode(mode);
    setManualVisible(true);
  }, []);

  const handleSubmitAI = useCallback(async (text) => {
    setAiLoading(true);
    try {
      const { drafts } = await parseBookkeeping(text, {
        aiConfig: state.aiConfig,
        accounts: state.accounts,
        ledgers: state.ledgers,
        categories: state.categories,
        activeLedger,
        refDate: todayStr(),
      });
      if (!drafts || drafts.length === 0) {
        Alert.alert('未能识别', '没有解析到金额，可补充金额再试或使用手动记账。');
        return;
      }
      setAiConfirm({ visible: true, sourceText: text, drafts });
    } catch {
      Alert.alert('识别失败', '请检查网络或切换手动记账。');
    } finally {
      setAiLoading(false);
    }
  }, [state.aiConfig, state.accounts, state.ledgers, state.categories, activeLedger]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={[styles.tabPane, activeTab !== 'home' && styles.hidden]}>
        <HomeTab
          month={homeMonth}
          onMonthChange={setHomeMonth}
          onOpenProfile={() => toggleProfile(true)}
          onEditTx={setEditingTx}
        />
      </View>

      <View style={[styles.tabPane, activeTab !== 'stats' && styles.hidden]}>
        <StatsTab
          month={statsMonth}
          onMonthChange={setStatsMonth}
          onOpenProfile={() => toggleProfile(true)}
          onOpenCategoryDetail={(params) => navigation.navigate('CategoryDetail', params)}
          onEditTx={setEditingTx}
        />
      </View>

      {aiLoading ? (
        <View pointerEvents="none" style={styles.loadingWrap}>
          <View style={[styles.loadingPill, { borderColor: colors.borderStrong }]}>
            <LiquidGlassSurface cornerRadius={20} isDark={isDark} interactive={false} />
            <ActivityIndicator size="small" color={colors.accent} style={{ zIndex: 2 }} />
            <Text style={[styles.loadingText, { color: colors.textStrong }]}>正在识别…</Text>
          </View>
        </View>
      ) : null}

      <BottomDock
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        expanded={dockExpanded}
        onExpandChange={setDockExpanded}
        onOpenManual={handleOpenManual}
        onSubmitText={handleSubmitAI}
      />

      {/* 「我的」从左侧展开的整屏侧边抽屉页 */}
      {profileOpen ? (
        <Reanimated.View style={[styles.sidebarOverlay, { backgroundColor: colors.scrim }, sidebarOverlayStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => toggleProfile(false)} />
        </Reanimated.View>
      ) : null}
      <GestureDetector gesture={sidebarPanGesture}>
        <Reanimated.View
          pointerEvents={profileOpen ? 'auto' : 'none'}
          style={[styles.sidebar, { width: winW, backgroundColor: colors.bg }, sidebarAnimStyle]}
        >
          <ProfileScreen
            navigation={navigation}
            onClose={() => toggleProfile(false)}
            parentPanGesture={sidebarPanGesture}
            isSwipeBlocked={isProfileSwipeBlocked}
          />
        </Reanimated.View>
      </GestureDetector>

      <ManualEntrySheet
        visible={manualVisible}
        initialMode={manualMode}
        onClose={() => setManualVisible(false)}
        onSwitchToAI={() => setDockExpanded(true)}
      />

      <AiConfirmSheet
        visible={aiConfirm.visible}
        sourceText={aiConfirm.sourceText}
        initialDrafts={aiConfirm.drafts}
        onClose={() => setAiConfirm({ visible: false, sourceText: '', drafts: [] })}
      />

      <TxEditSheet
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  tabPane: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
  loadingWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 146,
    alignItems: 'center',
    zIndex: 42,
  },
  loadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
    zIndex: 2,
  },
  sidebarOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 55,
  },
  sidebar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    zIndex: 60,
  },
});
