import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Sharing from 'expo-sharing';
import {
  BookOpen, Check, ChevronLeft, ChevronRight, Download, FolderTree, Pencil, Plus, RefreshCw, Sparkles, Trash2, Upload, X,
} from 'lucide-react-native';
import { BackGlassButton, TopBar } from '../components/TopBar';
import EyeToggleButton, { SleekEyeIcon } from '../components/EyeToggleButton';
import GlassButton from '../components/GlassButton';
import NativeSegmentedControl from '../components/NativeSegmentedControl';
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

export default function ProfileScreen({ navigation, onClose, parentPanGesture, isSwipeBlocked }) {
  const { colors, scheme, setScheme } = useTheme();
  const {
    state,
    activeLedger,
    setActiveLedger,
    assetTotals,
    hideFlags,
    toggleHide,
    addLedger,
    renameLedger,
    deleteLedger,
    addCategory,
    deleteCategory,
    renameCategory,
    renameSubCategory,
    deleteSubCategory,
    updateAiConfig,
  } = useCost();

  const handleClose = onClose || (() => navigation.goBack());

  // 滑动关闭「我的」期间，屏蔽内部卡片与按钮的误触响应
  const guardPress = (fn) => (e) => {
    if (isSwipeBlocked?.()) return;
    fn?.(e);
  };

  // 保护外观分段控件：在上面左右拖动时不误触「我的」左滑关闭手势
  const themeSegGesture = useMemo(() => {
    const g = Gesture.Native();
    return parentPanGesture ? g.blocksExternalGesture(parentPanGesture) : g;
  }, [parentPanGesture]);

  // 账本管理弹窗状态（支持新增、修改名称、删除）
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [newLedgerName, setNewLedgerName] = useState('');
  const [editingLedgerId, setEditingLedgerId] = useState(null);
  const [editingLedgerText, setEditingLedgerText] = useState('');

  // 分类管理弹窗状态（列表优先展示已有分类，支持一级/二级完整修改与删除）
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catTabIdx, setCatTabIdx] = useState(0); // 0 = 支出, 1 = 收入
  const [showAddCat1, setShowAddCat1] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatEmoji, setNewCatEmoji] = useState('🏷️');

  // 二级标签编辑子视图状态
  const [editingCat1, setEditingCat1] = useState(null);
  const [editCat1Name, setEditCat1Name] = useState('');
  const [editCat1Emoji, setEditCat1Emoji] = useState('🏷️');
  const [showCat1EmojiPicker, setShowCat1EmojiPicker] = useState(false);

  const [showAddSub, setShowAddSub] = useState(false);
  const [newSubTagName, setNewSubTagName] = useState('');
  const [newSubTagEmoji, setNewSubTagEmoji] = useState('🏷️');

  const [editingSubKey, setEditingSubKey] = useState(null);
  const [editingSubText, setEditingSubText] = useState('');
  const [editingSubEmoji, setEditingSubEmoji] = useState('🏷️');

  // AI 设置弹窗状态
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
  const catTree = state.categories[catType] || {};
  const catNames = Object.keys(catTree);
  const editingSubList = editingCat1 ? (catTree[editingCat1] || []) : [];

  const openEditCategory = (cat1Name) => {
    const meta = getCategoryMeta(cat1Name, '', state.customCatMeta, state.customSubMeta);
    setEditingCat1(cat1Name);
    setEditCat1Name(cat1Name);
    setEditCat1Emoji(meta.emoji || '🏷️');
    setShowCat1EmojiPicker(false);
    setShowAddSub(false);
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

  const handleConfirmDeleteCat1 = (targetCat1) => {
    if (catNames.length <= 1) {
      Alert.alert('提示', '至少保留一个一级分类');
      return;
    }
    Alert.alert('删除一级分类', `确定删除「${targetCat1}」及其下属二级标签吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          deleteCategory(catType, targetCat1);
          if (editingCat1 === targetCat1) setEditingCat1(null);
        },
      },
    ]);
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

  const handleSaveLedgerRename = () => {
    if (!editingLedgerId) return;
    const clean = editingLedgerText.trim();
    if (!clean) {
      Alert.alert('提示', '账本名称不能为空');
      return;
    }
    if (clean !== editingLedgerId && state.ledgers.some((l) => l.name === clean)) {
      Alert.alert('提示', `已存在同名账本「${clean}」`);
      return;
    }
    if (clean !== editingLedgerId) {
      renameLedger(editingLedgerId, clean);
      hapticSuccess();
    }
    setEditingLedgerId(null);
    setEditingLedgerText('');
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
          onPress={guardPress(() => {
            hapticLight();
            navigation.navigate('Assets');
          })}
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
                onPress={guardPress((e) => {
                  e?.stopPropagation?.();
                  toggleHide('assets');
                })}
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
            onPress={guardPress(() => {
              hapticLight();
              setNewLedgerName('');
              setEditingLedgerId(null);
              setLedgerModalOpen(true);
            })}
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
            onPress={guardPress(() => {
              hapticLight();
              setShowAddCat1(false);
              setNewCatName('');
              setEditingCat1(null);
              setEditingSubKey(null);
              setCatModalOpen(true);
            })}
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
            onPress={guardPress(() => {
              hapticLight();
              openAiModal();
            })}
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
            onPress={guardPress(() => {
              hapticLight();
              navigation.navigate('Import');
            })}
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
            onPress={guardPress(handleExport)}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sunken }]}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}>
              <NativeIcon name="square.and.arrow.up" fallback={Upload} size={16} color={colors.accent} />
            </View>
            <Text style={[styles.rowLabel, { color: colors.textStrong }]}>导出数据</Text>
            <NativeIcon name="chevron.right" fallback={ChevronRight} size={15} color={colors.textMuted} />
          </Pressable>
        </View>

        {/* 外观：仅浅色 / 深色切换 */}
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

      {/* 账本管理液态玻璃弹窗（支持切换、新增、修改名称、删除，无嵌套 Pressable 冲突） */}
      <GlassSheetModal
        visible={ledgerModalOpen}
        onClose={() => {
          setEditingLedgerId(null);
          setLedgerModalOpen(false);
        }}
        title="账本管理"
      >
        <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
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
              const isEditing = editingLedgerId === l.id;

              if (isEditing) {
                return (
                  <View key={l.id} style={[styles.itemRow, { backgroundColor: colors.sheetInner, borderColor: colors.accent }]}>
                    <View style={[styles.dot, { backgroundColor: l.color || colors.accent }]} />
                    <TextInput
                      value={editingLedgerText}
                      onChangeText={setEditingLedgerText}
                      autoFocus
                      returnKeyType="done"
                      onSubmitEditing={handleSaveLedgerRename}
                      style={[styles.subInlineInput, { color: colors.textStrong }]}
                    />
                    <Pressable hitSlop={8} onPress={handleSaveLedgerRename} style={[styles.subActionIcon, { backgroundColor: colors.accentSoft }]}>
                      <NativeIcon name="checkmark" fallback={Check} size={14} color={colors.accent} />
                    </Pressable>
                    <Pressable
                      hitSlop={8}
                      onPress={() => { setEditingLedgerId(null); setEditingLedgerText(''); }}
                      style={[styles.subActionIcon, { backgroundColor: colors.sunken }]}
                    >
                      <NativeIcon name="xmark" fallback={X} size={14} color={colors.textMuted} />
                    </Pressable>
                  </View>
                );
              }

              return (
                <View
                  key={l.id}
                  style={[
                    styles.itemRow,
                    { backgroundColor: colors.sheetInner, borderColor: isCur ? colors.accent : colors.sheetInnerBorder },
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      setActiveLedger(l.id);
                    }}
                    style={styles.itemMain}
                  >
                    <View style={[styles.dot, { backgroundColor: l.color || colors.accent }]} />
                    <Text style={[styles.itemName, { color: colors.textStrong }]} numberOfLines={1}>{l.name}</Text>
                    {isCur ? <Text style={[styles.curTag, { color: colors.accent }]}>当前</Text> : null}
                  </Pressable>
                  <View style={styles.rowActions}>
                    <Pressable
                      hitSlop={8}
                      onPress={() => {
                        hapticLight();
                        setEditingLedgerId(l.id);
                        setEditingLedgerText(l.name);
                      }}
                      style={[styles.iconActionBtn, { backgroundColor: colors.sunken }]}
                    >
                      <NativeIcon name="pencil" fallback={Pencil} size={13.5} color={colors.textSecondary} />
                    </Pressable>
                    {state.ledgers.length > 1 ? (
                      <Pressable
                        hitSlop={8}
                        onPress={() => {
                          Alert.alert('删除账本', `确定删除「${l.name}」吗？`, [
                            { text: '取消', style: 'cancel' },
                            { text: '删除', style: 'destructive', onPress: () => deleteLedger(l.id) },
                          ]);
                        }}
                        style={[styles.iconActionBtn, { backgroundColor: colors.dangerSoft }]}
                      >
                        <NativeIcon name="trash" fallback={Trash2} size={13.5} color={colors.danger} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </GlassSheetModal>

      {/* 分类管理液态玻璃弹窗：已有分类列表置顶清晰展示，一级与二级均支持直接修改名称/图标与删除 */}
      <GlassSheetModal
        visible={catModalOpen}
        onClose={() => {
          setEditingCat1(null);
          setEditingSubKey(null);
          setShowAddCat1(false);
          setShowAddSub(false);
          setCatModalOpen(false);
        }}
        fullHeight
        title={editingCat1 ? undefined : '分类管理'}
        headerLeft={editingCat1 ? (
          <View style={styles.catEditHead}>
            <Pressable
              hitSlop={8}
              onPress={() => {
                hapticLight();
                setEditingCat1(null);
                setEditingSubKey(null);
                setShowAddSub(false);
                setShowCat1EmojiPicker(false);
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
        headerRight={editingCat1 ? (
          <GlassButton
            onPress={() => {
              hapticLight();
              setShowAddSub((v) => !v);
            }}
            cornerRadius={17}
            contentStyle={styles.addHeaderPill}
          >
            <NativeIcon name="plus" fallback={Plus} size={13} color={colors.accent} />
            <Text style={[styles.addHeaderText, { color: colors.accent }]}>二级</Text>
          </GlassButton>
        ) : (
          <GlassButton
            onPress={() => {
              hapticLight();
              setShowAddCat1((v) => !v);
            }}
            cornerRadius={17}
            contentStyle={styles.addHeaderPill}
          >
            <NativeIcon name="plus" fallback={Plus} size={13} color={colors.accent} />
            <Text style={[styles.addHeaderText, { color: colors.accent }]}>新增</Text>
          </GlassButton>
        )}
      >
        {editingCat1 ? (
          <ScrollView
            contentContainerStyle={styles.modalBody}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 一级分类紧凑编辑区（名称、图标、删除） */}
            <View style={[styles.cat1EditCard, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
              <View style={styles.cat1EditRow}>
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    setShowCat1EmojiPicker((v) => !v);
                  }}
                  style={[styles.emojiTapBadge, { backgroundColor: colors.card, borderColor: showCat1EmojiPicker ? colors.accent : colors.border }]}
                >
                  <Text style={{ fontSize: 19 }}>{editCat1Emoji}</Text>
                </Pressable>
                <TextInput
                  value={editCat1Name}
                  onChangeText={setEditCat1Name}
                  placeholder="一级分类名称"
                  placeholderTextColor={colors.textMuted}
                  returnKeyType="done"
                  onSubmitEditing={handleSaveCat1Rename}
                  style={[styles.input, { flex: 1, backgroundColor: colors.card, borderColor: colors.border, color: colors.textStrong }]}
                />
                <Pressable onPress={handleSaveCat1Rename} style={[styles.saveSmallBtn, { backgroundColor: colors.accent }]}>
                  <Text style={styles.saveSmallText}>保存</Text>
                </Pressable>
                {catNames.length > 1 ? (
                  <Pressable
                    onPress={() => handleConfirmDeleteCat1(editingCat1)}
                    style={[styles.iconActionBtnLg, { backgroundColor: colors.dangerSoft }]}
                  >
                    <NativeIcon name="trash" fallback={Trash2} size={15} color={colors.danger} />
                  </Pressable>
                ) : null}
              </View>

              {showCat1EmojiPicker ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subEmojiEditStrip}>
                  {EMOJI_PALETTE.map((em) => {
                    const sel = editCat1Emoji === em;
                    return (
                      <Pressable
                        key={em}
                        onPress={() => {
                          hapticSelection();
                          setEditCat1Emoji(em);
                          renameCategory(catType, editingCat1, editCat1Name.trim() || editingCat1, em);
                          setShowCat1EmojiPicker(false);
                        }}
                        style={[
                          styles.emojiChipSmall,
                          { backgroundColor: sel ? colors.accentSoft : colors.card, borderColor: sel ? colors.accent : 'transparent' },
                        ]}
                      >
                        <Text style={{ fontSize: 16 }}>{em}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}
            </View>

            {/* 按需展开的新增二级标签卡片 */}
            {showAddSub ? (
              <View style={[styles.addPanel, { backgroundColor: colors.sheetInner, borderColor: colors.accent }]}>
                <View style={styles.addRow}>
                  <View style={[styles.subEmojiPreview, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={{ fontSize: 18 }}>{newSubTagEmoji}</Text>
                  </View>
                  <TextInput
                    value={newSubTagName}
                    onChangeText={setNewSubTagName}
                    autoFocus
                    placeholder="输入二级标签名称"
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
                      setShowAddSub(false);
                      hapticSuccess();
                    }}
                    style={[styles.input, { flex: 1, backgroundColor: colors.card, borderColor: colors.border, color: colors.textStrong }]}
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
                      setShowAddSub(false);
                      hapticSuccess();
                    }}
                    style={[styles.addBtn, { backgroundColor: colors.accent }]}
                  >
                    <Text style={styles.addBtnText}>添加</Text>
                  </Pressable>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subEmojiEditStrip}>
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
            ) : null}

            {/* 已有二级标签列表（首屏直接可见，每行独立编辑与删除按钮） */}
            <Text style={[styles.fieldLbl, { color: colors.textMuted, marginTop: 12 }]}>
              二级标签（{editingSubList.length}）
            </Text>

            <View style={styles.modalList}>
              {editingSubList.length === 0 ? (
                <Text style={[styles.emptySubText, { color: colors.textMuted }]}>暂无二级标签，点右上角「+ 二级」添加</Text>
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
                    <View
                      key={sub}
                      style={[styles.itemRow, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}
                    >
                      <Pressable
                        onPress={() => {
                          hapticLight();
                          setEditingSubKey(sub);
                          setEditingSubText(sub);
                          setEditingSubEmoji(subEm);
                        }}
                        style={styles.itemMain}
                      >
                        <View style={[styles.catBadgeSmall, { backgroundColor: parentMeta.bg }]}>
                          <Text style={{ fontSize: 16 }}>{subEm}</Text>
                        </View>
                        <Text style={[styles.itemName, { color: colors.textStrong }]} numberOfLines={1}>{sub}</Text>
                      </Pressable>
                      <View style={styles.rowActions}>
                        <Pressable
                          hitSlop={8}
                          onPress={() => {
                            hapticLight();
                            setEditingSubKey(sub);
                            setEditingSubText(sub);
                            setEditingSubEmoji(subEm);
                          }}
                          style={[styles.iconActionBtn, { backgroundColor: colors.sunken }]}
                        >
                          <NativeIcon name="pencil" fallback={Pencil} size={13.5} color={colors.textSecondary} />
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
                          style={[styles.iconActionBtn, { backgroundColor: colors.dangerSoft }]}
                        >
                          <NativeIcon name="trash" fallback={Trash2} size={13.5} color={colors.danger} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <NativeSegmentedControl
              segments={['支出', '收入']}
              selectedIndex={catTabIdx}
              onChange={(i) => {
                setCatTabIdx(i);
                setShowAddCat1(false);
              }}
              style={{ width: '100%', marginBottom: 12 }}
            />

            {/* 按需展开的新增一级分类卡片 */}
            {showAddCat1 ? (
              <View style={[styles.addPanel, { backgroundColor: colors.sheetInner, borderColor: colors.accent }]}>
                <View style={styles.addRow}>
                  <View style={[styles.subEmojiPreview, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={{ fontSize: 18 }}>{newCatEmoji}</Text>
                  </View>
                  <TextInput
                    value={newCatName}
                    onChangeText={setNewCatName}
                    autoFocus
                    placeholder="新增一级分类名称"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { flex: 1, backgroundColor: colors.card, borderColor: colors.border, color: colors.textStrong }]}
                  />
                  <Pressable
                    onPress={() => {
                      const clean = newCatName.trim();
                      if (!clean) return;
                      addCategory(catType, clean, '', newCatEmoji);
                      setNewCatName('');
                      setShowAddCat1(false);
                      hapticSuccess();
                    }}
                    style={[styles.addBtn, { backgroundColor: colors.accent }]}
                  >
                    <Text style={styles.addBtnText}>添加</Text>
                  </Pressable>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subEmojiEditStrip}>
                  {EMOJI_PALETTE.map((em) => {
                    const sel = newCatEmoji === em;
                    return (
                      <Pressable
                        key={em}
                        onPress={() => {
                          hapticSelection();
                          setNewCatEmoji(em);
                        }}
                        style={[
                          styles.emojiChipSmall,
                          { backgroundColor: sel ? colors.accentSoft : colors.card, borderColor: sel ? colors.accent : 'transparent' },
                        ]}
                      >
                        <Text style={{ fontSize: 16 }}>{em}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* 已有全部一级分类列表（首屏直接可见，点击管理二级标签，右侧直接修改/删除） */}
            <View style={styles.modalList}>
              {catNames.map((c) => {
                const meta = getCategoryMeta(c, '', state.customCatMeta, state.customSubMeta);
                return (
                  <View
                    key={c}
                    style={[styles.itemRow, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}
                  >
                    <Pressable
                      onPress={() => {
                        hapticLight();
                        openEditCategory(c);
                      }}
                      style={styles.itemMain}
                    >
                      <View style={[styles.catBadgeSmall, { backgroundColor: meta.bg }]}>
                        <Text style={{ fontSize: 16 }}>{meta.emoji}</Text>
                      </View>
                      <Text style={[styles.itemName, { color: colors.textStrong }]} numberOfLines={1}>{c}</Text>
                      <NativeIcon name="chevron.right" fallback={ChevronRight} size={14} color={colors.textMuted} />
                    </Pressable>
                    <View style={styles.rowActions}>
                      <Pressable
                        hitSlop={8}
                        onPress={() => {
                          hapticLight();
                          openEditCategory(c);
                        }}
                        style={[styles.iconActionBtn, { backgroundColor: colors.sunken }]}
                      >
                        <NativeIcon name="pencil" fallback={Pencil} size={13.5} color={colors.textSecondary} />
                      </Pressable>
                      {catNames.length > 1 ? (
                        <Pressable
                          hitSlop={8}
                          onPress={() => handleConfirmDeleteCat1(c)}
                          style={[styles.iconActionBtn, { backgroundColor: colors.dangerSoft }]}
                        >
                          <NativeIcon name="trash" fallback={Trash2} size={13.5} color={colors.danger} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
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
    padding: 16,
  },
  addHeaderPill: {
    height: 32,
    paddingHorizontal: 11,
    gap: 4,
  },
  addHeaderText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  addPanel: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    marginBottom: 12,
    gap: 8,
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    height: 40,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  addBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  modalList: {
    gap: 8,
    marginTop: 4,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  itemMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  iconActionBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionBtnLg: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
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
  cat1EditCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
    marginBottom: 10,
  },
  cat1EditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emojiTapBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveSmallBtn: {
    height: 40,
    paddingHorizontal: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveSmallText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  emptySubText: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 22,
  },
  subInlineInput: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    paddingVertical: 0,
  },
  subActionIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subEmojiPreview: {
    width: 40,
    height: 40,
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
    width: 34,
    height: 34,
    borderRadius: 10,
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
    marginBottom: 6,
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
