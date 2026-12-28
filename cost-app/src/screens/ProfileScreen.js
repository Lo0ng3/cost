import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Sharing from 'expo-sharing';
import {
  BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, Download, FolderTree, Pencil, RefreshCw, Sparkles, Trash2, Upload, X,
} from 'lucide-react-native';
import { BackGlassButton, TopBar } from '../components/TopBar';
import EyeToggleButton, { SleekEyeIcon } from '../components/EyeToggleButton';
import GlassButton from '../components/GlassButton';
import NativeSegmentedControl from '../components/NativeSegmentedControl';
import NativeMenuButton from '../components/NativeMenuButton';
import GlassSheetModal from '../components/GlassSheetModal';
import NativeIcon from '../components/NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { AI_PRESETS, EMOJI_PALETTE, getCategoryMeta, getSubEmoji } from '../data/defaults';
import { queryApiBalance } from '../utils/aiParser';
import { encodeJsonToBase64 } from '../utils/importers';
import { writeExportBase64 } from '../utils/nativeBridge';
import { fmtMoney, fmtSignedMoney, todayStr } from '../utils/format';
import { hapticLight, hapticSelection, hapticSuccess } from '../utils/haptics';

export default function ProfileScreen({ navigation, onClose, parentPanGesture }) {
  const { colors, scheme, setScheme } = useTheme();
  const {
    state,
    activeLedger,
    setActiveLedger,
    assetTotals,
    hideFlags,
    toggleHide,
    addLedger,
    deleteLedger,
    addCategory,
    deleteCategory,
    renameCategory,
    renameSubCategory,
    deleteSubCategory,
    updateAiConfig,
  } = useCost();

  const handleClose = onClose || (() => navigation.goBack());

  // 保护外观分段控件：在上面左右拖动时不误触「我的」左滑关闭手势
  const themeSegGesture = useMemo(() => {
    const g = Gesture.Native();
    return parentPanGesture ? g.blocksExternalGesture(parentPanGesture) : g;
  }, [parentPanGesture]);

  // 三个统一管理弹窗：账本管理、分类管理、AI 设置
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [newLedgerName, setNewLedgerName] = useState('');

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catTabIdx, setCatTabIdx] = useState(0); // 0 = 支出, 1 = 收入
  const [newCatName, setNewCatName] = useState('');
  const [newCatParent, setNewCatParent] = useState(''); // '' = 新增一级分类
  const [newCatEmoji, setNewCatEmoji] = useState('🏷️');

  // 二级标签编辑子视图状态
  const [editingCat1, setEditingCat1] = useState(null);
  const [editCat1Name, setEditCat1Name] = useState('');
  const [editCat1Emoji, setEditCat1Emoji] = useState('🏷️');
  const [newSubTagName, setNewSubTagName] = useState('');
  const [newSubTagEmoji, setNewSubTagEmoji] = useState('🏷️');
  const [editingSubKey, setEditingSubKey] = useState(null);
  const [editingSubText, setEditingSubText] = useState('');
  const [editingSubEmoji, setEditingSubEmoji] = useState('🏷️');

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiProvider, setAiProvider] = useState(state.aiConfig.provider || 'deepseek');
  const [aiBaseUrl, setAiBaseUrl] = useState(state.aiConfig.baseUrl || '');
  const [aiModel, setAiModel] = useState(state.aiConfig.model || '');
  const [aiKey, setAiKey] = useState(state.aiConfig.apiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [balLoading, setBalLoading] = useState(false);
  const [balResult, setBalResult] = useState(null);

  const openAiModal = () => {
    setAiProvider(state.aiConfig.provider || 'deepseek');
    setAiBaseUrl(state.aiConfig.baseUrl || '');
    setAiModel(state.aiConfig.model || '');
    setAiKey(state.aiConfig.apiKey || '');
    setShowKey(false);
    setBalLoading(false);
    setBalResult(state.aiConfig.lastBalanceInfo || null);
    setAiModalOpen(true);
  };

  const handleQueryBalance = async () => {
    if (balLoading) return;
    setBalLoading(true);
    setBalResult(null);
    try {
      const res = await queryApiBalance({ baseUrl: aiBaseUrl, apiKey: aiKey });
      setBalResult(res);
      if (res.ok) {
        hapticSuccess();
        // 同步缓存最新查到的余额展示（若当前 Key 与已保存 Key 一致则立即更新）
        if (aiKey.trim() && aiKey.trim() === (state.aiConfig.apiKey || '').trim()) {
          updateAiConfig({ lastBalanceInfo: res });
        }
      }
    } finally {
      setBalLoading(false);
    }
  };

  const handleExport = async () => {
    hapticLight();
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        ledgers: state.ledgers,
        accounts: state.accounts,
        categories: state.categories,
        customCatMeta: state.customCatMeta,
        customSubMeta: state.customSubMeta,
        transactions: state.transactions,
        transfers: state.transfers,
      };
      const b64 = encodeJsonToBase64(payload);
      const filename = `zhiguang_backup_${todayStr()}.json`;
      const uri = await writeExportBase64(filename, b64);
      if (!uri) {
        Alert.alert('导出失败', '请在 iOS 设备上导出备份文件。');
        return;
      }
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'application/json', UTI: 'public.json' });
      } else {
        Alert.alert('已导出', `文件已保存：${filename}`);
      }
    } catch {
      Alert.alert('导出失败', '请稍后重试');
    }
  };

  const catType = catTabIdx === 1 ? 'income' : 'expense';
  const catNames = Object.keys(state.categories[catType] || {});
  const editingSubList = editingCat1 ? (state.categories[catType]?.[editingCat1] || []) : [];

  const openEditCategory = (cat1Name) => {
    const meta = getCategoryMeta(cat1Name, '', state.customCatMeta, state.customSubMeta);
    setEditingCat1(cat1Name);
    setEditCat1Name(cat1Name);
    setEditCat1Emoji(meta.emoji || '🏷️');
    setNewSubTagName('');
    setNewSubTagEmoji(meta.emoji || '🏷️');
    setEditingSubKey(null);
    setEditingSubText('');
    setEditingSubEmoji('🏷️');
  };

  const handleSaveCat1Rename = () => {
    const clean = editCat1Name.trim();
    if (!clean || !editingCat1) return;
    if (clean !== editingCat1 && catNames.includes(clean)) {
      Alert.alert('提示', `已存在同名分类「${clean}」`);
      return;
    }
    renameCategory(catType, editingCat1, clean, editCat1Emoji);
    setEditingCat1(clean);
    hapticSuccess();
  };

  const handleSaveSubRename = () => {
    if (!editingCat1 || !editingSubKey) return;
    const clean = editingSubText.trim();
    if (!clean) {
      Alert.alert('提示', '二级标签名称不能为空');
      return;
    }
    if (clean !== editingSubKey && editingSubList.includes(clean)) {
      Alert.alert('提示', `已存在同名二级标签「${clean}」`);
      return;
    }
    renameSubCategory(catType, editingCat1, editingSubKey, clean, editingSubEmoji);
    hapticSuccess();
    setEditingSubKey(null);
    setEditingSubText('');
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <TopBar
        left={<BackGlassButton onPress={handleClose} />}
        center={<Text style={[styles.topTitle, { color: colors.textStrong }]}>我的</Text>}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 资产负债汇总卡（仅总资产/净资产/总负债由 hideFlags.assets 控制） */}
        <Pressable
          onPress={() => {
            hapticLight();
            navigation.navigate('Assets');
          }}
          style={({ pressed }) => [
            styles.assetCard,
            { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.92 : 1 },
          ]}
        >
          <View style={styles.assetHead}>
            <View style={styles.assetTitleRow}>
              <Text style={[styles.assetTitle, { color: colors.textStrong }]}>资产负债</Text>
              <EyeToggleButton
                hidden={hideFlags.assets}
                onPress={(e) => {
                  e?.stopPropagation?.();
                  toggleHide('assets');
                }}
                size={16}
              />
            </View>
            <View style={styles.assetMore}>
              <Text style={[styles.assetMoreText, { color: colors.textMuted }]}>详情</Text>
              <NativeIcon name="chevron.right" fallback={ChevronRight} size={14} color={colors.textMuted} />
            </View>
          </View>

          <Text style={[styles.netLbl, { color: colors.textMuted }]}>净资产</Text>
          <Text style={[styles.netBig, { color: colors.textStrong }]} numberOfLines={1} adjustsFontSizeToFit>
            {fmtSignedMoney(assetTotals.net, hideFlags.assets)}
          </Text>

          <View style={[styles.assetFoot, { borderTopColor: colors.divider }]}>
            <View style={styles.assetFootCol}>
              <Text style={[styles.footLbl, { color: colors.textMuted }]}>总资产</Text>
              <Text style={[styles.footVal, { color: colors.green }]}>
                {fmtMoney(assetTotals.assets, hideFlags.assets)}
              </Text>
            </View>
            <View style={styles.assetFootCol}>
              <Text style={[styles.footLbl, { color: colors.textMuted }]}>总负债</Text>
              <Text style={[styles.footVal, { color: colors.danger }]}>
                {fmtMoney(assetTotals.debt, hideFlags.assets)}
              </Text>
            </View>
          </View>
        </Pressable>

        {/* 管理组：账本管理 & 分类管理（全应用唯一管理入口） */}
        <Text style={[styles.secTitle, { color: colors.textMuted }]}>管理</Text>
        <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable
            onPress={() => {
              hapticLight();
              setNewLedgerName('');
              setLedgerModalOpen(true);
            }}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sunken }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}>
              <NativeIcon name="book.closed.fill" fallback={BookOpen} size={16} color={colors.accent} />
            </View>
            <Text style={[styles.rowLabel, { color: colors.textStrong }]}>账本管理</Text>
            <Text style={[styles.rowValue, { color: colors.textMuted }]}>{state.ledgers.length} 个</Text>
            <NativeIcon name="chevron.right" fallback={ChevronRight} size={15} color={colors.textMuted} />
            <View style={[styles.rowDivider, { backgroundColor: colors.divider }]} />
          </Pressable>

          <Pressable
            onPress={() => {
              hapticLight();
              setNewCatName('');
              setNewCatParent('');
              setEditingCat1(null);
              setEditingSubKey(null);
              setCatModalOpen(true);
            }}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sunken }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.orangeSoft }]}>
              <NativeIcon name="square.grid.2x2.fill" fallback={FolderTree} size={16} color={colors.orange} />
            </View>
            <Text style={[styles.rowLabel, { color: colors.textStrong }]}>分类管理</Text>
            <NativeIcon name="chevron.right" fallback={ChevronRight} size={15} color={colors.textMuted} />
          </Pressable>
        </View>

        {/* 设置与数据组 */}
        <Text style={[styles.secTitle, { color: colors.textMuted }]}>设置与数据</Text>
        <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable
            onPress={() => {
              hapticLight();
              openAiModal();
            }}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sunken }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.purpleSoft }]}>
              <NativeIcon name="sparkles" fallback={Sparkles} size={16} color={colors.purple} />
            </View>
            <Text style={[styles.rowLabel, { color: colors.textStrong }]}>AI 记账设置</Text>
            <Text style={[styles.rowValue, { color: state.aiConfig.apiKey ? colors.green : colors.textMuted }]}>
              {state.aiConfig.apiKey
                ? (state.aiConfig.lastBalanceInfo?.supported ? state.aiConfig.lastBalanceInfo.summary : '已配置')
                : '未配置'}
            </Text>
            <NativeIcon name="chevron.right" fallback={ChevronRight} size={15} color={colors.textMuted} />
            <View style={[styles.rowDivider, { backgroundColor: colors.divider }]} />
          </Pressable>

          <Pressable
            onPress={() => {
              hapticLight();
              navigation.navigate('Import');
            }}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sunken }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.greenSoft }]}>
              <NativeIcon name="square.and.arrow.down" fallback={Download} size={16} color={colors.green} />
            </View>
            <Text style={[styles.rowLabel, { color: colors.textStrong }]}>导入数据</Text>
            <NativeIcon name="chevron.right" fallback={ChevronRight} size={15} color={colors.textMuted} />
            <View style={[styles.rowDivider, { backgroundColor: colors.divider }]} />
          </Pressable>

          <Pressable
            onPress={handleExport}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sunken }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}>
              <NativeIcon name="square.and.arrow.up" fallback={Upload} size={16} color={colors.accent} />
            </View>
            <Text style={[styles.rowLabel, { color: colors.textStrong }]}>导出数据</Text>
            <NativeIcon name="chevron.right" fallback={ChevronRight} size={15} color={colors.textMuted} />
          </Pressable>
        </View>

        {/* 外观：仅浅色 / 深色切换，无透明度滑块 */}
        <Text style={[styles.secTitle, { color: colors.textMuted }]}>外观</Text>
        <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { color: colors.textStrong }]}>界面主题</Text>
            <GestureDetector gesture={themeSegGesture}>
              <View>
                <NativeSegmentedControl
                  segments={['浅色', '深色']}
                  selectedIndex={scheme === 'dark' ? 1 : 0}
                  onChange={(i) => setScheme(i === 1 ? 'dark' : 'light')}
                  style={{ width: 118 }}
                />
              </View>
            </GestureDetector>
          </View>
        </View>
      </ScrollView>

      {/* 账本管理液态玻璃弹窗（无预算字段） */}
      <GlassSheetModal
        visible={ledgerModalOpen}
        onClose={() => setLedgerModalOpen(false)}
        title="账本管理"
      >
        <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
          <View style={styles.addRow}>
            <TextInput
              value={newLedgerName}
              onChangeText={setNewLedgerName}
              placeholder="新建账本名称（如：旅行、装修）"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { flex: 1, backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
            />
            <Pressable
              onPress={() => {
                if (!newLedgerName.trim()) return;
                addLedger(newLedgerName.trim());
                setNewLedgerName('');
                hapticSuccess();
              }}
              style={[styles.addBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={styles.addBtnText}>添加</Text>
            </Pressable>
          </View>

          <View style={styles.modalList}>
            {state.ledgers.map((l) => {
              const isCur = activeLedger === l.id;
              return (
                <Pressable
                  key={l.id}
                  onPress={() => {
                    hapticSelection();
                    setActiveLedger(l.id);
                  }}
                  style={[
                    styles.itemRow,
                    { backgroundColor: colors.sheetInner, borderColor: isCur ? colors.accent : colors.sheetInnerBorder },
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: l.color || colors.accent }]} />
                  <Text style={[styles.itemName, { color: colors.textStrong }]}>{l.name}</Text>
                  {isCur ? <Text style={[styles.curTag, { color: colors.accent }]}>当前</Text> : null}
                  {state.ledgers.length > 1 ? (
                    <Pressable
                      hitSlop={8}
                      onPress={() => {
                        Alert.alert('删除账本', `确定删除「${l.name}」吗？`, [
                          { text: '取消', style: 'cancel' },
                          { text: '删除', style: 'destructive', onPress: () => deleteLedger(l.id) },
                        ]);
                      }}
                    >
                      <NativeIcon name="trash" fallback={Trash2} size={15} color={colors.textMuted} />
                    </Pressable>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </GlassSheetModal>

      {/* 分类管理液态玻璃弹窗（一级列表仅显示图标与名称，点击进入可修改一级名称及全部二级标签） */}
      <GlassSheetModal
        visible={catModalOpen}
        onClose={() => {
          setEditingCat1(null);
          setEditingSubKey(null);
          setCatModalOpen(false);
        }}
        title={editingCat1 ? undefined : '分类管理'}
        headerLeft={editingCat1 ? (
          <View style={styles.catEditHead}>
            <Pressable
              hitSlop={8}
              onPress={() => {
                hapticLight();
                setEditingCat1(null);
                setEditingSubKey(null);
              }}
              style={styles.catBackRow}
            >
              <NativeIcon name="chevron.left" fallback={ChevronLeft} size={16} color={colors.accent} />
              <Text style={[styles.catBackText, { color: colors.accent }]}>返回</Text>
            </Pressable>
            <Text style={[styles.catEditTitle, { color: colors.textStrong }]} numberOfLines={1}>
              {editingCat1}
            </Text>
          </View>
        ) : undefined}
      >
        {editingCat1 ? (
          <ScrollView
            contentContainerStyle={styles.modalBody}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 一级分类名称与图标修改 */}
            <Text style={[styles.fieldLbl, { color: colors.textMuted }]}>一级分类</Text>
            <View style={styles.addRow}>
              <TextInput
                value={editCat1Name}
                onChangeText={setEditCat1Name}
                placeholder="一级分类名称"
                placeholderTextColor={colors.textMuted}
                returnKeyType="done"
                onSubmitEditing={handleSaveCat1Rename}
                style={[styles.input, { flex: 1, backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
              />
              <Pressable
                onPress={handleSaveCat1Rename}
                style={[styles.addBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={styles.addBtnText}>保存</Text>
              </Pressable>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.emojiStrip}>
              {EMOJI_PALETTE.map((em) => {
                const sel = editCat1Emoji === em;
                return (
                  <Pressable
                    key={em}
                    onPress={() => {
                      hapticSelection();
                      setEditCat1Emoji(em);
                      renameCategory(catType, editingCat1, editCat1Name.trim() || editingCat1, em);
                    }}
                    style={[
                      styles.emojiChip,
                      { backgroundColor: sel ? colors.accentSoft : colors.sheetInner, borderColor: sel ? colors.accent : 'transparent' },
                    ]}
                  >
                    <Text style={{ fontSize: 17 }}>{em}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* 二级标签新增与编辑（含二级图标选择） */}
            <Text style={[styles.fieldLbl, { color: colors.textMuted, marginTop: 10 }]}>二级标签</Text>
            <View style={styles.addRow}>
              <View style={[styles.subEmojiPreview, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
                <Text style={{ fontSize: 18 }}>{newSubTagEmoji}</Text>
              </View>
              <TextInput
                value={newSubTagName}
                onChangeText={setNewSubTagName}
                placeholder={`在「${editingCat1}」下新增二级标签`}
                placeholderTextColor={colors.textMuted}
                returnKeyType="done"
                onSubmitEditing={() => {
                  const clean = newSubTagName.trim();
                  if (!clean) return;
                  if (editingSubList.includes(clean)) {
                    Alert.alert('提示', `已存在「${clean}」`);
                    return;
                  }
                  addCategory(catType, clean, editingCat1, newSubTagEmoji);
                  setNewSubTagName('');
                  hapticSuccess();
                }}
                style={[styles.input, { flex: 1, backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
              />
              <Pressable
                onPress={() => {
                  const clean = newSubTagName.trim();
                  if (!clean) return;
                  if (editingSubList.includes(clean)) {
                    Alert.alert('提示', `已存在「${clean}」`);
                    return;
                  }
                  addCategory(catType, clean, editingCat1, newSubTagEmoji);
                  setNewSubTagName('');
                  hapticSuccess();
                }}
                style={[styles.addBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={styles.addBtnText}>添加</Text>
              </Pressable>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.emojiStrip}>
              {EMOJI_PALETTE.map((em) => {
                const sel = newSubTagEmoji === em;
                return (
                  <Pressable
                    key={`newsub_${em}`}
                    onPress={() => {
                      hapticSelection();
                      setNewSubTagEmoji(em);
                    }}
                    style={[
                      styles.emojiChip,
                      { backgroundColor: sel ? colors.accentSoft : colors.sheetInner, borderColor: sel ? colors.accent : 'transparent' },
                    ]}
                  >
                    <Text style={{ fontSize: 16 }}>{em}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.modalList}>
              {editingSubList.length === 0 ? (
                <Text style={[styles.emptySubText, { color: colors.textMuted }]}>暂无二级标签，可在上方添加</Text>
              ) : (
                editingSubList.map((sub) => {
                  const isEditingThis = editingSubKey === sub;
                  const subEm = getSubEmoji(editingCat1, sub, state.customCatMeta, state.customSubMeta);
                  const parentMeta = getCategoryMeta(editingCat1, '', state.customCatMeta, state.customSubMeta);

                  if (isEditingThis) {
                    return (
                      <View
                        key={sub}
                        style={[styles.subEditCard, { backgroundColor: colors.sheetInner, borderColor: colors.accent }]}
                      >
                        <View style={styles.subEditRow}>
                          <View style={[styles.catBadgeSmall, { backgroundColor: parentMeta.bg }]}>
                            <Text style={{ fontSize: 16 }}>{editingSubEmoji}</Text>
                          </View>
                          <TextInput
                            value={editingSubText}
                            onChangeText={setEditingSubText}
                            autoFocus
                            returnKeyType="done"
                            onSubmitEditing={handleSaveSubRename}
                            style={[styles.subInlineInput, { color: colors.textStrong }]}
                          />
                          <Pressable hitSlop={8} onPress={handleSaveSubRename} style={[styles.subActionIcon, { backgroundColor: colors.accentSoft }]}>
                            <NativeIcon name="checkmark" fallback={Check} size={14} color={colors.accent} />
                          </Pressable>
                          <Pressable
                            hitSlop={8}
                            onPress={() => {
                              setEditingSubKey(null);
                              setEditingSubText('');
                            }}
                            style={[styles.subActionIcon, { backgroundColor: colors.sunken }]}
                          >
                            <NativeIcon name="xmark" fallback={X} size={14} color={colors.textMuted} />
                          </Pressable>
                        </View>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subEmojiEditStrip}>
                          {EMOJI_PALETTE.map((em) => {
                            const sel = editingSubEmoji === em;
                            return (
                              <Pressable
                                key={`editsub_${em}`}
                                onPress={() => {
                                  hapticSelection();
                                  setEditingSubEmoji(em);
                                }}
                                style={[
                                  styles.emojiChipSmall,
                                  { backgroundColor: sel ? colors.accentSoft : colors.card, borderColor: sel ? colors.accent : 'transparent' },
                                ]}
                              >
                                <Text style={{ fontSize: 15 }}>{em}</Text>
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      </View>
                    );
                  }

                  return (
                    <Pressable
                      key={sub}
                      onPress={() => {
                        hapticLight();
                        setEditingSubKey(sub);
                        setEditingSubText(sub);
                        setEditingSubEmoji(subEm);
                      }}
                      style={({ pressed }) => [
                        styles.itemRow,
                        { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, opacity: pressed ? 0.85 : 1 },
                      ]}
                    >
                      <View style={[styles.catBadgeSmall, { backgroundColor: parentMeta.bg }]}>
                        <Text style={{ fontSize: 16 }}>{subEm}</Text>
                      </View>
                      <Text style={[styles.itemName, { color: colors.textStrong }]}>{sub}</Text>
                      <Pressable
                        hitSlop={8}
                        onPress={() => {
                          hapticLight();
                          setEditingSubKey(sub);
                          setEditingSubText(sub);
                          setEditingSubEmoji(subEm);
                        }}
                      >
                        <NativeIcon name="pencil" fallback={Pencil} size={14} color={colors.textMuted} />
                      </Pressable>
                      <Pressable
                        hitSlop={8}
                        onPress={() => {
                          Alert.alert('删除二级标签', `确定删除「${sub}」吗？`, [
                            { text: '取消', style: 'cancel' },
                            {
                              text: '删除',
                              style: 'destructive',
                              onPress: () => deleteSubCategory(catType, editingCat1, sub),
                            },
                          ]);
                        }}
                      >
                        <NativeIcon name="trash" fallback={Trash2} size={15} color={colors.textMuted} />
                      </Pressable>
                    </Pressable>
                  );
                })
              )}
            </View>
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
            <NativeSegmentedControl
              segments={['支出', '收入']}
              selectedIndex={catTabIdx}
              onChange={(i) => {
                setCatTabIdx(i);
                setNewCatParent('');
              }}
              style={{ width: '100%', marginBottom: 12 }}
            />

            <View style={styles.addRow}>
              <TextInput
                value={newCatName}
                onChangeText={setNewCatName}
                placeholder={newCatParent ? `在「${newCatParent}」下新增二级分类` : '新增一级分类名称'}
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { flex: 1, backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
              />
              <Pressable
                onPress={() => {
                  if (!newCatName.trim()) return;
                  addCategory(catType, newCatName.trim(), newCatParent, newCatEmoji);
                  setNewCatName('');
                  hapticSuccess();
                }}
                style={[styles.addBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={styles.addBtnText}>添加</Text>
              </Pressable>
            </View>

            <View style={styles.catAddOpts}>
              <NativeMenuButton
                items={[
                  { id: '', title: '作为一级分类', selected: !newCatParent },
                  ...catNames.map((c) => ({ id: c, title: `归属：${c}`, selected: newCatParent === c })),
                ]}
                onSelect={setNewCatParent}
                cornerRadius={12}
                style={styles.parentPickBtn}
              >
                <Text style={[styles.parentPickText, { color: colors.textStrong }]} numberOfLines={1}>
                  {newCatParent ? `归属：${newCatParent}` : '作为一级分类'}
                </Text>
                <NativeIcon name="chevron.down" fallback={ChevronDown} size={12} color={colors.textMuted} />
              </NativeMenuButton>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.emojiStrip}>
              {EMOJI_PALETTE.map((em) => {
                const sel = newCatEmoji === em;
                return (
                  <Pressable
                    key={em}
                    onPress={() => setNewCatEmoji(em)}
                    style={[
                      styles.emojiChip,
                      { backgroundColor: sel ? colors.accentSoft : colors.sheetInner, borderColor: sel ? colors.accent : 'transparent' },
                    ]}
                  >
                    <Text style={{ fontSize: 17 }}>{em}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.modalList}>
              {catNames.map((c) => {
                const meta = getCategoryMeta(c, '', state.customCatMeta);
                return (
                  <Pressable
                    key={c}
                    onPress={() => {
                      hapticLight();
                      openEditCategory(c);
                    }}
                    style={({ pressed }) => [
                      styles.itemRow,
                      { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <View style={[styles.catBadgeSmall, { backgroundColor: meta.bg }]}>
                      <Text style={{ fontSize: 16 }}>{meta.emoji}</Text>
                    </View>
                    <Text style={[styles.itemName, { color: colors.textStrong }]}>{c}</Text>
                    <NativeIcon name="chevron.right" fallback={ChevronRight} size={14} color={colors.textMuted} />
                    {catNames.length > 1 ? (
                      <Pressable
                        hitSlop={8}
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          Alert.alert('删除分类', `确定删除「${c}」吗？`, [
                            { text: '取消', style: 'cancel' },
                            { text: '删除', style: 'destructive', onPress: () => deleteCategory(catType, c) },
                          ]);
                        }}
                      >
                        <NativeIcon name="trash" fallback={Trash2} size={15} color={colors.textMuted} />
                      </Pressable>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}
      </GlassSheetModal>

      {/* AI 设置液态玻璃弹窗 */}
      <GlassSheetModal
        visible={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        title="AI 记账设置"
        footer={(
          <Pressable
            onPress={() => {
              updateAiConfig({
                provider: aiProvider,
                baseUrl: aiBaseUrl.trim(),
                model: aiModel.trim(),
                apiKey: aiKey.trim(),
                lastBalanceInfo: balResult?.ok ? balResult : null,
              });
              hapticSuccess();
              setAiModalOpen(false);
            }}
            style={[styles.savePrimaryBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.savePrimaryText}>保存</Text>
          </Pressable>
        )}
      >
        <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
          <View style={styles.presetRow}>
            {Object.entries(AI_PRESETS).map(([key, cfg]) => {
              const active = aiProvider === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    hapticSelection();
                    setAiProvider(key);
                    setAiBaseUrl(cfg.baseUrl);
                    setAiModel(cfg.model);
                    setBalResult(null);
                  }}
                  style={[
                    styles.presetPill,
                    { backgroundColor: active ? colors.accentSoft : colors.sheetInner, borderColor: active ? colors.accent : colors.sheetInnerBorder },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: '600', color: active ? colors.accent : colors.textSecondary }}>
                    {cfg.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.fieldLbl, { color: colors.textMuted }]}>接口地址</Text>
          <TextInput
            value={aiBaseUrl}
            onChangeText={(v) => {
              setAiBaseUrl(v);
              setBalResult(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://api.deepseek.com/v1"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
          />

          <Text style={[styles.fieldLbl, { color: colors.textMuted, marginTop: 10 }]}>模型</Text>
          <TextInput
            value={aiModel}
            onChangeText={setAiModel}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="deepseek-chat"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
          />

          <Text style={[styles.fieldLbl, { color: colors.textMuted, marginTop: 10 }]}>API Key</Text>
          <View style={[styles.keyRow, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
            <TextInput
              value={aiKey}
              onChangeText={(v) => {
                setAiKey(v);
                setBalResult(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry={!showKey}
              placeholder="输入你的 API Key"
              placeholderTextColor={colors.textMuted}
              style={[styles.keyInput, { color: colors.textStrong }]}
            />
            <Pressable onPress={() => setShowKey((v) => !v)} hitSlop={8}>
              <SleekEyeIcon hidden={!showKey} size={17} color={colors.textMuted} />
            </Pressable>
          </View>

          {/* 账户余额查询区 */}
          <View style={[styles.balBox, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
            <View style={styles.balInfo}>
              <Text style={[styles.balLabel, { color: colors.textMuted }]}>账户余额</Text>
              {balResult ? (
                balResult.ok ? (
                  <>
                    <Text
                      style={[
                        styles.balValue,
                        { color: balResult.available ? colors.green : colors.danger },
                      ]}
                    >
                      {balResult.summary}
                    </Text>
                    {balResult.detail ? (
                      <Text style={[styles.balDetail, { color: colors.textMuted }]} numberOfLines={1}>
                        {balResult.detail}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={[styles.balErr, { color: colors.danger }]}>{balResult.error}</Text>
                )
              ) : (
                <Text style={[styles.balDetail, { color: colors.textMuted }]}>
                  {aiKey.trim() ? '点击右侧查询当前余额' : '填入 API Key 后可查询'}
                </Text>
              )}
            </View>

            <GlassButton
              onPress={handleQueryBalance}
              disabled={balLoading || !aiKey.trim()}
              cornerRadius={14}
              style={(!aiKey.trim() && !balLoading) ? { opacity: 0.45 } : null}
              contentStyle={styles.balQueryBtn}
            >
              {balLoading ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <>
                  <NativeIcon name="arrow.clockwise" fallback={RefreshCw} size={13} color={colors.accent} />
                  <Text style={[styles.balQueryText, { color: colors.accent }]}>
                    {balResult ? '刷新' : '查询余额'}
                  </Text>
                </>
              )}
            </GlassButton>
          </View>
        </ScrollView>
      </GlassSheetModal>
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
    paddingTop: 8,
    paddingBottom: 42,
  },
  assetCard: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 18,
  },
  assetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  assetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  assetTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  assetMore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  assetMoreText: {
    fontSize: 12.5,
  },
  netLbl: {
    fontSize: 12,
  },
  netBig: {
    fontSize: 28,
    fontWeight: '800',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  assetFoot: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  assetFootCol: {
    flex: 1,
  },
  footLbl: {
    fontSize: 11.5,
  },
  footVal: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  secTitle: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 6,
    marginBottom: 6,
    marginTop: 4,
  },
  groupCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 11,
  },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
  },
  rowValue: {
    fontSize: 13,
    marginRight: 2,
  },
  rowDivider: {
    position: 'absolute',
    left: 55,
    right: 14,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  modalBody: {
    padding: 18,
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  input: {
    height: 42,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  addBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  modalList: {
    gap: 8,
    marginTop: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  catBadgeSmall: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
  },
  curTag: {
    fontSize: 12,
    fontWeight: '600',
  },
  catAddOpts: {
    marginBottom: 10,
  },
  parentPickBtn: {
    height: 36,
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
  },
  parentPickText: {
    fontSize: 13,
    fontWeight: '600',
    marginRight: 5,
  },
  emojiStrip: {
    gap: 7,
    paddingBottom: 10,
  },
  emojiChip: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catEditHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catBackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  catBackText: {
    fontSize: 14,
    fontWeight: '600',
  },
  catEditTitle: {
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
  },
  emptySubText: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 18,
  },
  subInlineInput: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    paddingVertical: 0,
  },
  subActionIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subEmojiPreview: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subEditCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  subEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  subEmojiEditStrip: {
    gap: 6,
    paddingTop: 2,
  },
  emojiChipSmall: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  presetPill: {
    flex: 1,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLbl: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 5,
  },
  keyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 42,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    gap: 8,
  },
  keyInput: {
    flex: 1,
    fontSize: 14,
  },
  balBox: {
    marginTop: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  balInfo: {
    flex: 1,
    minWidth: 0,
  },
  balLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  balValue: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  balDetail: {
    fontSize: 11.5,
    marginTop: 2,
  },
  balErr: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 3,
  },
  balQueryBtn: {
    height: 34,
    paddingHorizontal: 12,
    gap: 5,
    minWidth: 74,
  },
  balQueryText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  savePrimaryBtn: {
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savePrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
