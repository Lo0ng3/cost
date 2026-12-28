import React, { useEffect, useState } from 'react';
import {
  Dimensions, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Reanimated, {
  runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { X } from 'lucide-react-native';
import LiquidGlassSurface from './LiquidGlassSurface';
import GlassButton from './GlassButton';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';

const SCREEN_H = Dimensions.get('window').height;
const SPRING_IN = { damping: 24, stiffness: 260, mass: 0.78 };

// 印记同款液态玻璃二级弹窗容器（带优雅进出场弹性动画与键盘避让）
export default function GlassSheetModal({
  visible,
  onClose,
  title,
  subtitle,
  heightRatio = 0.78,
  fullHeight = false,
  headerLeft,
  headerRight,
  footer,
  children,
}) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);

  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withSpring(1, SPRING_IN);
    } else if (mounted) {
      progress.value = withTiming(0, { duration: 210 }, (done) => {
        if (done) runOnJS(setMounted)(false);
      });
    }
  }, [visible, mounted, progress]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * (SCREEN_H * 0.55) }],
  }));

  if (!mounted) return null;

  const sheetHeightStyle = fullHeight
    ? { height: Math.round(SCREEN_H * 0.90) }
    : { maxHeight: Math.round(SCREEN_H * heightRatio) };

  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Reanimated.View>

        <Reanimated.View
          style={[
            styles.sheetWrap,
            sheetHeightStyle,
            { shadowColor: colors.shadow, shadowOpacity: isDark ? 0.45 : 0.16 },
            sheetStyle,
          ]}
        >
          <View
            style={[
              styles.sheetClip,
              fullHeight && { flex: 1 },
              {
                borderColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.82)',
                paddingBottom: Math.max(16, insets.bottom + 6),
              },
            ]}
          >
            <LiquidGlassSurface cornerRadius={30} isDark={isDark} interactive={false} />
            <View style={[styles.handle, { backgroundColor: colors.sheetHandle }]} />

            {(title || headerLeft || headerRight) ? (
              <View style={[styles.head, { borderBottomColor: colors.sheetInnerBorder }]}>
                <View style={styles.headLeft}>
                  {headerLeft || (
                    <View>
                      <Text style={[styles.title, { color: colors.textStrong }]}>{title}</Text>
                      {subtitle ? <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>{subtitle}</Text> : null}
                    </View>
                  )}
                </View>
                <View style={styles.headRight}>
                  {headerRight}
                  <GlassButton onPress={onClose} cornerRadius={17} style={styles.closeBtn} contentStyle={styles.closeBtn}>
                    <NativeIcon name="xmark" fallback={X} size={15} color={colors.textStrong} />
                  </GlassButton>
                </View>
              </View>
            ) : null}

            <View style={[styles.body, fullHeight && { flex: 1 }]}>{children}</View>

            {footer ? (
              <View style={[styles.foot, { borderTopColor: colors.sheetInnerBorder }]}>
                {footer}
              </View>
            ) : null}
          </View>
        </Reanimated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetWrap: {
    width: '100%',
    shadowOffset: { width: 0, height: -8 },
    shadowRadius: 28,
    elevation: 18,
  },
  sheetClip: {
    flexShrink: 1,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 9,
    marginBottom: 8,
    zIndex: 2,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    zIndex: 2,
  },
  headLeft: {
    flex: 1,
    paddingRight: 8,
  },
  headRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
  },
  body: {
    flexShrink: 1,
    zIndex: 2,
  },
  foot: {
    paddingHorizontal: 18,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    zIndex: 2,
  },
});
