import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { ChevronRight, FileJson, FileSpreadsheet, Landmark, MessageCircle, Wallet } from 'lucide-react-native';
import { BackGlassButton, TopBar } from '../components/TopBar';
import NativeIcon from '../components/NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { importFromBase64 } from '../utils/importers';
import { readFileAsBase64 } from '../utils/nativeBridge';
import { hapticLight, hapticSuccess } from '../utils/haptics';

const SOURCES = [
  { id: 'kapi', title: '咔皮记账', ext: '.xlsx', sf: 'doc.text.fill', fb: FileSpreadsheet, tint: '#1D63ED' },
  { id: 'generic', title: '钱迹 / 通用表格', ext: '.xlsx / .csv', sf: 'tablecells.fill', fb: Landmark, tint: '#8B5CF6' },
  { id: 'wechat', title: '微信账单', ext: '.xlsx / .csv', sf: 'message.fill', fb: MessageCircle, tint: '#109B6A' },
  { id: 'alipay', title: '支付宝账单', ext: '.csv', sf: 'wallet.pass.fill', fb: Wallet, tint: '#0284C7' },
  { id: 'json', title: '本地备份', ext: '.json', sf: 'doc.badge.gearshape', fb: FileJson, tint: '#EA7A2E' },
];

export default function ImportScreen({ navigation }) {
  const { colors } = useTheme();
  const { applyImportedResult } = useCost();
  const [busyId, setBusyId] = useState(null);

  const handlePick = async (source) => {
    if (busyId) return;
    hapticLight();
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.length) return;

      const file = picked.assets[0];
      setBusyId(source.id);
      const b64 = await readFileAsBase64(file.uri);
      if (!b64) {
        Alert.alert('读取失败', '无法读取所选文件，请重试。');
        return;
      }

      const result = importFromBase64(b64, source.id);
      const { txCount, xferCount } = applyImportedResult(result);
      hapticSuccess();
      Alert.alert(
        '导入完成',
        xferCount > 0 ? `已导入 ${txCount} 笔账单、${xferCount} 条转账校准记录。` : `已导入 ${txCount} 笔账单。`,
        [{ text: '好', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      Alert.alert('导入失败', err?.message || '文件格式不支持或内容为空');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <TopBar
        left={<BackGlassButton onPress={() => navigation.goBack()} />}
        center={<Text style={[styles.topTitle, { color: colors.textStrong }]}>导入数据</Text>}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.secTitle, { color: colors.textMuted }]}>选择来源</Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {SOURCES.map((src, idx) => {
            const loading = busyId === src.id;
            return (
              <Pressable
                key={src.id}
                onPress={() => handlePick(src)}
                disabled={!!busyId}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: colors.sunken },
                ]}
              >
                <View style={[styles.iconBox, { backgroundColor: `${src.tint}1A` }]}>
                  <NativeIcon name={src.sf} fallback={src.fb} size={17} color={src.tint} />
                </View>
                <View style={styles.mid}>
                  <Text style={[styles.title, { color: colors.textStrong }]}>{src.title}</Text>
                  <Text style={[styles.ext, { color: colors.textMuted }]}>{src.ext}</Text>
                </View>
                {loading ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <NativeIcon name="chevron.right" fallback={ChevronRight} size={15} color={colors.textMuted} />
                )}
                {idx < SOURCES.length - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topTitle: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 42,
  },
  secTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    paddingHorizontal: 6,
    marginBottom: 8,
  },
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mid: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
  },
  ext: {
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    position: 'absolute',
    left: 62,
    right: 14,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
