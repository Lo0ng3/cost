import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Reanimated, {
  FadeInDown, FadeOutDown, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { ArrowLeftRight, ArrowUp, Home, Maximize2, Mic, Plus, Target } from 'lucide-react-native';
import LiquidGlassSurface from './LiquidGlassSurface';
import GlassButton from './GlassButton';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { hapticLight, hapticSelection } from '../utils/haptics';
import {
  cancelNativeSpeech,
  hasNativeSpeech,
  requestSpeechPermissions,
  startNativeSpeech,
  stopNativeSpeech,
  subscribeSpeechEvent,
} from '../utils/nativeBridge';

let NativeTabBarView = null;
if (Platform.OS === 'ios') {
  try {
    NativeTabBarView = requireNativeViewManager('CostNative', 'NativeTabBarView');
  } catch {
    NativeTabBarView = null;
  }
}

const SPRING = { damping: 22, stiffness: 260, mass: 0.78 };
const COLLAPSED_H = 54;
const EXPANDED_H = 228;

export default function BottomDock({
  activeTab,
  onSelectTab,
  expanded,
  onExpandChange,
  onOpenManual,
  onSubmitText,
}) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const inputRef = useRef(null);

  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [kbHeight, setKbHeight] = useState(0);

  const expandProgress = useSharedValue(0);
  const kbLift = useSharedValue(0);

  // 键盘平滑抬升（确保展开态输入框紧贴键盘上方）
  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEv, (e) => {
      const h = e?.endCoordinates?.height || 0;
      setKbHeight(h);
      kbLift.value = withTiming(h, { duration: Platform.OS === 'ios' ? (e.duration || 250) : 180 });
    });
    const s2 = Keyboard.addListener(hideEv, (e) => {
      setKbHeight(0);
      kbLift.value = withTiming(0, { duration: Platform.OS === 'ios' ? (e.duration || 220) : 180 });
    });
    return () => { s1.remove(); s2.remove(); };
  }, [kbLift]);

  useEffect(() => {
    expandProgress.value = withSpring(expanded ? 1 : 0, SPRING);
    if (!expanded) {
      stopNativeSpeech();
      setListening(false);
      Keyboard.dismiss();
    }
  }, [expanded, expandProgress]);

  // 订阅原生 iOS SFSpeechRecognizer 实时语音流与音量波形
  useEffect(() => {
    if (!hasNativeSpeech) return undefined;
    const r1 = subscribeSpeechEvent('onSpeechResult', (ev) => {
      if (typeof ev?.text === 'string') setText(ev.text);
    });
    const r2 = subscribeSpeechEvent('onSpeechState', (ev) => {
      setListening(!!ev?.listening);
    });
    const r3 = subscribeSpeechEvent('onSpeechLevel', (ev) => {
      if (typeof ev?.level === 'number') setLevel(ev.level);
    });
    const r4 = subscribeSpeechEvent('onSpeechError', () => {
      setListening(false);
    });
    return () => {
      r1.remove();
      r2.remove();
      r3.remove();
      r4.remove();
    };
  }, []);

  const toggleVoice = useCallback(async () => {
    hapticLight();
    if (listening) {
      stopNativeSpeech();
      setListening(false);
      return;
    }
    if (!hasNativeSpeech) {
      Alert.alert('语音记账', '请在 iOS 设备上使用系统语音转文字，或直接在此输入文字。');
      return;
    }
    const perm = await requestSpeechPermissions();
    if (!perm?.granted) {
      Alert.alert('需要权限', '请在系统设置中允许访问麦克风和语音识别。');
      return;
    }
    Keyboard.dismiss();
    const res = await startNativeSpeech('zh-CN');
    if (!res?.ok) {
      Alert.alert('无法启动语音', res?.reason || '请稍后重试');
    }
  }, [listening]);

  const handleOpenWithVoice = useCallback(() => {
    hapticLight();
    onExpandChange(true);
    setTimeout(() => { toggleVoice(); }, 180);
  }, [onExpandChange, toggleVoice]);

  const handleOpenTyping = useCallback(() => {
    hapticLight();
    onExpandChange(true);
    setTimeout(() => { inputRef.current?.focus(); }, 220);
  }, [onExpandChange]);

  const handleCollapse = useCallback(() => {
    cancelNativeSpeech();
    setListening(false);
    Keyboard.dismiss();
    onExpandChange(false);
  }, [onExpandChange]);

  const handleSend = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed) return;
    stopNativeSpeech();
    setListening(false);
    Keyboard.dismiss();
    onExpandChange(false);
    onSubmitText?.(trimmed);
    setText('');
  }, [text, onExpandChange, onSubmitText]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: expandProgress.value,
  }));

  const morphShellStyle = useAnimatedStyle(() => ({
    height: COLLAPSED_H + expandProgress.value * (EXPANDED_H - COLLAPSED_H),
    borderRadius: 27 + expandProgress.value * 1,
    transform: [{ translateY: expandProgress.value > 0.05 ? -kbLift.value : 0 }],
  }));

  const collapsedRowStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - expandProgress.value * 2.2),
  }));

  const expandedInnerStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, (expandProgress.value - 0.25) * 1.4),
  }));

  const bottomPad = Math.max(16, insets.bottom + 4);
  const canSend = text.trim().length > 0;
  const tabIndex = activeTab === 'stats' ? 1 : 0;
  const showInput = activeTab !== 'stats';

  useEffect(() => {
    if (!showInput && expanded) {
      onExpandChange?.(false);
    }
  }, [showInput, expanded, onExpandChange]);

  return (
    <>
      {/* 背景轻遮罩（展开语音/文字卡片时平滑淡入） */}
      {showInput ? (
        <Reanimated.View
          pointerEvents={expanded ? 'auto' : 'none'}
          style={[StyleSheet.absoluteFill, styles.scrim, { backgroundColor: colors.scrim }, scrimStyle]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={handleCollapse} />
        </Reanimated.View>
      ) : null}

      <View pointerEvents="box-none" style={[styles.dockWrap, { paddingBottom: bottomPad }]}>
        {/* 上层：液态玻璃 AI 输入胶囊 — 仅在记账页显示，统计页不放记账入口 */}
        {showInput ? (
          <Reanimated.View entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(140)}>
            <Reanimated.View
              style={[
                styles.morphOuter,
                { shadowColor: colors.shadow, shadowOpacity: isDark ? 0.42 : 0.14 },
                morphShellStyle,
              ]}
            >
          <View
            style={[
              styles.morphInner,
              Platform.OS !== 'ios' && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
            ]}
          >
            <LiquidGlassSurface cornerRadius={28} isDark={isDark} interactive />

            {/* 收起态单行胶囊 */}
            <Reanimated.View
              pointerEvents={expanded ? 'none' : 'auto'}
              style={[StyleSheet.absoluteFill, styles.collapsedRow, collapsedRowStyle]}
            >
              <Pressable onPress={handleOpenTyping} style={styles.triggerArea}>
                <Text style={[styles.triggerText, { color: colors.textMuted }]}>说说这笔账…</Text>
              </Pressable>
              <View style={styles.collapsedBtns}>
                <GlassButton onPress={handleOpenWithVoice} cornerRadius={19} style={styles.circle38} contentStyle={styles.circle38}>
                  <NativeIcon name="mic.fill" fallback={Mic} size={17} color={colors.textStrong} />
                </GlassButton>
                <GlassButton onPress={() => onOpenManual?.('expense')} cornerRadius={19} style={styles.circle38} contentStyle={styles.circle38}>
                  <NativeIcon name="plus" fallback={Plus} size={18} color={colors.textStrong} />
                </GlassButton>
              </View>
            </Reanimated.View>

            {/* 展开态悬浮语音/文字卡片（对齐参考图 1，无下方多余示例） */}
            <Reanimated.View
              pointerEvents={expanded ? 'auto' : 'none'}
              style={[styles.expandedBox, expandedInnerStyle]}
            >
              <View style={styles.expTop}>
                <Text style={[styles.expTitle, { color: colors.textStrong }]}>有什么要记的？</Text>
                <View style={styles.expTopBtns}>
                  <GlassButton
                    onPress={() => {
                      handleCollapse();
                      setTimeout(() => onOpenManual?.('expense'), 140);
                    }}
                    cornerRadius={17}
                    contentStyle={styles.switchPill}
                  >
                    <NativeIcon name="arrow.left.arrow.right" fallback={ArrowLeftRight} size={13} color={colors.textStrong} />
                    <Text style={[styles.switchPillText, { color: colors.textStrong }]}>手动记账</Text>
                  </GlassButton>
                  <GlassButton onPress={handleCollapse} cornerRadius={17} style={styles.circle34} contentStyle={styles.circle34}>
                    <NativeIcon name="arrow.down.right.and.arrow.up.left" fallback={Maximize2} size={14} color={colors.textStrong} />
                  </GlassButton>
                </View>
              </View>

              <View style={[styles.inputFrame, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
                <TextInput
                  ref={inputRef}
                  value={text}
                  onChangeText={setText}
                  placeholder="你说吧，我在听～"
                  placeholderTextColor={colors.textMuted}
                  multiline
                  returnKeyType="send"
                  blurOnSubmit
                  onSubmitEditing={handleSend}
                  style={[styles.textInput, { color: colors.textStrong }]}
                />
                <View style={styles.frameFoot}>
                  {listening ? (
                    <View style={styles.waveRow}>
                      {[0.6, 1, 0.8, 1.1, 0.7].map((mul, idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.waveBar,
                            {
                              backgroundColor: colors.accent,
                              height: Math.max(6, Math.min(22, 6 + level * 18 * mul)),
                            },
                          ]}
                        />
                      ))}
                    </View>
                  ) : <View />}

                  <View style={styles.frameBtns}>
                    <Pressable
                      onPress={toggleVoice}
                      style={[
                        styles.round36,
                        { backgroundColor: listening ? colors.accent : colors.accentSoft },
                      ]}
                    >
                      <NativeIcon name="mic.fill" fallback={Mic} size={16} color={listening ? '#FFFFFF' : colors.accent} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        handleCollapse();
                        setTimeout(() => onOpenManual?.('expense'), 140);
                      }}
                      style={[styles.round36, { backgroundColor: colors.sunken }]}
                    >
                      <NativeIcon name="plus" fallback={Plus} size={17} color={colors.textSecondary} />
                    </Pressable>
                    <Pressable
                      onPress={handleSend}
                      disabled={!canSend}
                      style={[
                        styles.round36,
                        { backgroundColor: canSend ? colors.accent : colors.accentSoft },
                      ]}
                    >
                      <NativeIcon
                        name="arrow.up"
                        fallback={ArrowUp}
                        size={16}
                        color={canSend ? '#FFFFFF' : colors.accent}
                        style={!canSend ? { opacity: 0.45 } : null}
                      />
                    </Pressable>
                  </View>
                </View>
              </View>
            </Reanimated.View>
          </View>
            </Reanimated.View>
          </Reanimated.View>
        ) : null}

        {/* 下层：记账 & 统计 两项原生液态玻璃导航（键盘弹起时自动隐藏） */}
        {kbHeight === 0 ? (
          <View style={styles.tabWrap}>
            {Platform.OS === 'ios' && NativeTabBarView ? (
              <View style={[styles.nativeTabShadow, { shadowColor: colors.shadow, shadowOpacity: isDark ? 0.30 : 0.10 }]}>
                <NativeTabBarView
                  icons={['house', 'scope']}
                  selectedIcons={['house.fill', 'scope']}
                  selectedIndex={tabIndex}
                  isDark={isDark}
                  activeColor={colors.textStrong}
                  inactiveColor={colors.textMuted}
                  onValueChange={(e) => {
                    const idx = e?.nativeEvent?.index;
                    if (idx === 0 || idx === 1) {
                      hapticSelection();
                      onSelectTab?.(idx === 1 ? 'stats' : 'home');
                    }
                  }}
                  style={styles.nativeTabBar}
                />
              </View>
            ) : (
              <View style={[styles.fallbackTabBar, { backgroundColor: colors.glassFallback, borderColor: colors.borderStrong }]}>
                {[
                  { id: 'home', sf: 'house', sfSel: 'house.fill', fb: Home },
                  { id: 'stats', sf: 'scope', sfSel: 'scope', fb: Target },
                ].map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => {
                        hapticSelection();
                        onSelectTab?.(t.id);
                      }}
                      style={[
                        styles.fallbackTabBtn,
                        active && { backgroundColor: colors.card },
                      ]}
                    >
                      <NativeIcon
                        name={active ? t.sfSel : t.sf}
                        fallback={t.fb}
                        size={21}
                        color={active ? colors.textStrong : colors.textMuted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  scrim: {
    zIndex: 35,
  },
  dockWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    zIndex: 45,
    gap: 10,
  },
  morphOuter: {
    width: '100%',
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 10,
  },
  morphInner: {
    flex: 1,
    borderRadius: 28,
    overflow: 'hidden',
  },
  collapsedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 18,
    paddingRight: 7,
    zIndex: 2,
  },
  triggerArea: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
  },
  triggerText: {
    fontSize: 14.5,
  },
  collapsedBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  circle38: {
    width: 38,
    height: 38,
  },
  circle34: {
    width: 34,
    height: 34,
  },
  expandedBox: {
    flex: 1,
    padding: 15,
    justifyContent: 'space-between',
    zIndex: 2,
  },
  expTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  expTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  expTopBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchPill: {
    height: 34,
    paddingHorizontal: 12,
    gap: 5,
  },
  switchPillText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  inputFrame: {
    flex: 1,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 9,
    justifyContent: 'space-between',
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
    padding: 0,
  },
  frameFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
  },
  waveBar: {
    width: 3.5,
    borderRadius: 2,
  },
  frameBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  round36: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabWrap: {
    alignItems: 'center',
  },
  nativeTabShadow: {
    width: 212,
    height: 48,
    borderRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 8,
  },
  nativeTabBar: {
    width: 212,
    height: 48,
  },
  fallbackTabBar: {
    width: 212,
    height: 48,
    borderRadius: 24,
    padding: 4,
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
  },
  fallbackTabBtn: {
    flex: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
