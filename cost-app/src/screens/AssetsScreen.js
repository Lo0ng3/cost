import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowLeftRight, ChevronRight, CreditCard, Landmark, Plus, TrendingUp, Wallet } from 'lucide-react-native';
import { BackGlassButton, TopBar } from '../components/TopBar';
import GlassButton from '../components/GlassButton';
import EyeToggleButton from '../components/EyeToggleButton';
import NativeSegmentedControl from '../components/NativeSegmentedControl';
import GlassSheetModal from '../components/GlassSheetModal';
import ManualEntrySheet from '../components/ManualEntrySheet';
import { TransferEditSheet } from '../components/TxEditSheet';
import { AssetTrendChart } from '../components/Charts';
import NativeIcon from '../components/NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { fmtMoney, fmtSignedMoney, formatMonthDay, rawMoney } from '../utils/format';
import { hapticLight, hapticSelection, hapticSuccess } from '../utils/haptics';

const GROUPS = [
  { key: 'savings', title: '储蓄卡与零钱' },
  { key: 'invest', title: '理财' },
  { key: 'debt', title: '欠款与负债' },
];

function AccountIcon({ icon, color }) {
  const map = {
    wallet: { sf: 'wallet.pass.fill', fb: Wallet },
    bank: { sf: 'building.columns.fill', fb: Landmark },
    card: { sf: 'creditcard.fill', fb: CreditCard },
    trend: { sf: 'chart.line.uptrend.xyaxis', fb: TrendingUp },
    debt: { sf: 'creditcard.trianglebadge.exclamationmark', fb: CreditCard },
  };
  const item = map[icon] || map.bank;
  return <NativeIcon name={item.sf} fallback={item.fb} size={17} color={color} />;
}

export default function AssetsScreen({ navigation }) {
  const { colors } = useTheme();
  const {
    state,
    assetTotals,
    monthlyHistory,
    hideFlags,
    toggleHide,
    calibrateAccount,
    addAccount,
  } = useCost();

  const [rangeIdx, setRangeIdx] = useState(0); // 0 = 近6月, 1 = 全年
  const [metric, setMetric] = useState('net'); // 'net' | 'assets' | 'debt'
  const [selectedIdx, setSelectedIdx] = useState(null);

  const [calibratingAcc, setCalibratingAcc] = useState(null);
  const [calibVal, setCalibVal] = useState('');
  const [calibNote, setCalibNote] = useState('');

  const [addAccOpen, setAddAccOpen] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccGroup, setNewAccGroup] = useState('savings');
  const [newAccBal, setNewAccBal] = useState('');

  const [transferSheetOpen, setTransferSheetOpen] = useState(false);
  const [editingTransfer, setEditingTransfer] = useState(null);

  const trendData = useMemo(() => (
    rangeIdx === 0 ? monthlyHistory.slice(-6) : monthlyHistory
  ), [monthlyHistory, rangeIdx]);

  const activePoint = trendData[selectedIdx != null && selectedIdx < trendData.length ? selectedIdx : trendData.length - 1];
  const prevMonthNet = monthlyHistory.length >= 2 ? monthlyHistory[monthlyHistory.length - 2].net : assetTotals.net;
  const monthDelta = Math.round((assetTotals.net - prevMonthNet) * 100) / 100;

  const totalScale = Math.max(1, assetTotals.savings + assetTotals.invest + assetTotals.debt);
  const pctSav = (assetTotals.savings / totalScale) * 100;
  const pctInv = (assetTotals.invest / totalScale) * 100;
  const pctDebt = (assetTotals.debt / totalScale) * 100;

  const recentTransfers = useMemo(() => (
    [...state.transfers].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)).slice(0, 12)
  ), [state.transfers]);

  const openCalibrate = (acc) => {
    hapticLight();
    setCalibratingAcc(acc);
    setCalibVal(String(acc.balance ?? 0));
    setCalibNote('');
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <TopBar
        left={<BackGlassButton onPress={() => navigation.goBack()} />}
        center={<Text style={[styles.topTitle, { color: colors.textStrong }]}>资产负债</Text>}
        right={(
          <GlassButton
            onPress={() => {
              setNewAccName('');
              setNewAccGroup('savings');
              setNewAccBal('');
              setAddAccOpen(true);
            }}
            cornerRadius={17}
            contentStyle={styles.addAccBtn}
          >
            <NativeIcon name="plus" fallback={Plus} size={14} color={colors.textStrong} />
            <Text style={[styles.addAccText, { color: colors.textStrong }]}>账户</Text>
          </GlassButton>
        )}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 净资产总览卡（仅总资产/净资产/总负债由 hideFlags.assets 控制） */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.heroHead}>
            <View style={styles.heroLblRow}>
              <Text style={[styles.heroLbl, { color: colors.textMuted }]}>净资产</Text>
              <EyeToggleButton hidden={hideFlags.assets} onPress={() => toggleHide('assets')} size={24} />
            </View>
            {!hideFlags.assets && monthDelta !== 0 ? (
              <View style={[styles.deltaTag, { backgroundColor: monthDelta > 0 ? colors.greenSoft : colors.dangerSoft }]}>
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: monthDelta > 0 ? colors.green : colors.danger }}>
                  较上月 {fmtSignedMoney(monthDelta, false, true)}
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={[styles.heroVal, { color: colors.textStrong }]} numberOfLines={1} adjustsFontSizeToFit>
            {fmtSignedMoney(assetTotals.net, hideFlags.assets)}
          </Text>

          <View style={styles.splitRow}>
            <View style={styles.splitCol}>
              <Text style={[styles.splitLbl, { color: colors.textMuted }]}>总资产</Text>
              <Text style={[styles.splitVal, { color: colors.green }]}>
                {fmtMoney(assetTotals.assets, hideFlags.assets)}
              </Text>
            </View>
            <View style={styles.splitCol}>
              <Text style={[styles.splitLbl, { color: colors.textMuted }]}>总负债</Text>
              <Text style={[styles.splitVal, { color: colors.danger }]}>
                {fmtMoney(assetTotals.debt, hideFlags.assets)}
              </Text>
            </View>
          </View>

          {/* 资产结构比例条 */}
          <View style={[styles.ratioTrack, { backgroundColor: colors.sunken }]}>
            {pctSav > 0 ? <View style={{ width: `${pctSav}%`, backgroundColor: colors.green }} /> : null}
            {pctInv > 0 ? <View style={{ width: `${pctInv}%`, backgroundColor: colors.accent }} /> : null}
            {pctDebt > 0 ? <View style={{ width: `${pctDebt}%`, backgroundColor: colors.danger }} /> : null}
          </View>
          <View style={styles.ratioLegend}>
            <View style={styles.legItem}>
              <View style={[styles.legDot, { backgroundColor: colors.green }]} />
              <Text style={[styles.legText, { color: colors.textMuted }]}>储蓄卡</Text>
            </View>
            <View style={styles.legItem}>
              <View style={[styles.legDot, { backgroundColor: colors.accent }]} />
              <Text style={[styles.legText, { color: colors.textMuted }]}>理财</Text>
            </View>
            <View style={styles.legItem}>
              <View style={[styles.legDot, { backgroundColor: colors.danger }]} />
              <Text style={[styles.legText, { color: colors.textMuted }]}>负债</Text>
            </View>
          </View>
        </View>

        {/* 资产趋势曲线 */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.trendHead}>
            <Text style={[styles.cardTitle, { color: colors.textStrong }]}>资产趋势</Text>
            <NativeSegmentedControl
              segments={['近6月', '全年']}
              selectedIndex={rangeIdx}
              onChange={(i) => {
                setRangeIdx(i);
                setSelectedIdx(null);
              }}
              style={{ width: 116 }}
            />
          </View>

          <View style={styles.metricRow}>
            {[
              { id: 'net', label: '净资产', col: colors.accent },
              { id: 'assets', label: '总资产', col: colors.green },
              { id: 'debt', label: '总负债', col: colors.danger },
            ].map((m) => {
              const active = metric === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => {
                    hapticSelection();
                    setMetric(m.id);
                  }}
                  style={[
                    styles.metricPill,
                    { backgroundColor: active ? colors.sunken : 'transparent', borderColor: active ? m.col : colors.border },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: active ? '700' : '500', color: active ? m.col : colors.textSecondary }}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <AssetTrendChart
            data={trendData}
            metric={metric}
            selectedIndex={selectedIdx}
            onSelectIndex={(idx) => {
              hapticSelection();
              setSelectedIdx(idx);
            }}
          />

          {activePoint ? (
            <View style={[styles.readout, { backgroundColor: colors.sunken }]}>
              <View style={styles.readCell}>
                <Text style={[styles.readLbl, { color: colors.textMuted }]}>{activePoint.ym} 净资产</Text>
                <Text style={[styles.readVal, { color: colors.textStrong }]}>
                  {fmtSignedMoney(activePoint.net, hideFlags.assets)}
                </Text>
              </View>
              <View style={styles.readCell}>
                <Text style={[styles.readLbl, { color: colors.textMuted }]}>总资产</Text>
                <Text style={[styles.readVal, { color: colors.green }]}>
                  {fmtMoney(activePoint.assets, hideFlags.assets)}
                </Text>
              </View>
              <View style={styles.readCell}>
                <Text style={[styles.readLbl, { color: colors.textMuted }]}>总负债</Text>
                <Text style={[styles.readVal, { color: colors.danger }]}>
                  {fmtMoney(activePoint.debt, hideFlags.assets)}
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* 分组账户清单（细项余额始终可见，点击直接校准） */}
        {GROUPS.map((g) => {
          const accs = state.accounts.filter((a) => a.group === g.key);
          if (!accs.length) return null;
          const groupSum = Math.round(accs.reduce((s, a) => s + Number(a.balance || 0), 0) * 100) / 100;
          return (
            <View key={g.key} style={styles.accSection}>
              <View style={styles.secHead}>
                <Text style={[styles.secTitle, { color: colors.textSecondary }]}>{g.title}</Text>
                <Text style={[styles.secSum, { color: g.key === 'debt' ? colors.danger : colors.textMuted }]}>
                  {rawMoney(groupSum)}
                </Text>
              </View>
              <View style={[styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {accs.map((acc, idx) => (
                  <Pressable
                    key={acc.id}
                    onPress={() => openCalibrate(acc)}
                    style={({ pressed }) => [
                      styles.accRow,
                      pressed && { backgroundColor: colors.sunken },
                    ]}
                  >
                    <View style={[styles.accBadge, { backgroundColor: `${acc.color || colors.accent}1E` }]}>
                      <AccountIcon icon={acc.icon} color={acc.color || colors.accent} />
                    </View>
                    <Text style={[styles.accName, { color: colors.textStrong }]}>{acc.name}</Text>
                    <Text style={[styles.accBal, { color: g.key === 'debt' ? colors.danger : colors.textStrong }]}>
                      {rawMoney(acc.balance)}
                    </Text>
                    <NativeIcon name="chevron.right" fallback={ChevronRight} size={14} color={colors.textMuted} />
                    {idx < accs.length - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}

        {/* 转账与余额校准记录（点击任意一条可修改/删除） */}
        <View style={styles.accSection}>
          <View style={styles.secHead}>
            <Text style={[styles.secTitle, { color: colors.textSecondary }]}>转账与校准</Text>
            <GlassButton
              onPress={() => setTransferSheetOpen(true)}
              cornerRadius={13}
              contentStyle={styles.xferBtn}
            >
              <NativeIcon name="arrow.left.arrow.right" fallback={ArrowLeftRight} size={12} color={colors.accent} />
              <Text style={[styles.xferBtnText, { color: colors.accent }]}>互转</Text>
            </GlassButton>
          </View>
          <View style={[styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {recentTransfers.length === 0 ? (
              <View style={styles.emptyRow}>
                <Text style={{ fontSize: 13, color: colors.textMuted }}>暂无转账或校准记录</Text>
              </View>
            ) : (
              recentTransfers.map((xf, idx) => {
                const isTransfer = xf.type === 'transfer';
                const title = isTransfer
                  ? `${xf.fromAccount || '?'} → ${xf.toAccount || '?'}`
                  : `${xf.toAccount || xf.fromAccount || '账户'} · 余额校准`;
                return (
                  <Pressable
                    key={xf.id}
                    onPress={() => setEditingTransfer(xf)}
                    style={({ pressed }) => [
                      styles.accRow,
                      pressed && { backgroundColor: colors.sunken },
                    ]}
                  >
                    <View style={[styles.accBadge, { backgroundColor: isTransfer ? colors.purpleSoft : colors.accentSoft }]}>
                      <NativeIcon
                        name="arrow.left.arrow.right"
                        fallback={ArrowLeftRight}
                        size={15}
                        color={isTransfer ? colors.purple : colors.accent}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.accName, { color: colors.textStrong }]} numberOfLines={1}>{title}</Text>
                      <Text style={[styles.xfSub, { color: colors.textMuted }]} numberOfLines={1}>
                        {formatMonthDay(xf.date)}{xf.note ? ` · ${xf.note}` : ''}
                      </Text>
                    </View>
                    <Text style={[styles.accBal, { color: colors.textStrong }]}>{rawMoney(xf.amount)}</Text>
                    {idx < recentTransfers.length - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                  </Pressable>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>

      {/* 余额校准液态玻璃弹窗 */}
      <GlassSheetModal
        visible={!!calibratingAcc}
        onClose={() => setCalibratingAcc(null)}
        title={calibratingAcc ? `校准余额 · ${calibratingAcc.name}` : '校准余额'}
        footer={(
          <Pressable
            onPress={() => {
              const num = parseFloat(calibVal);
              if (!Number.isFinite(num) || num < 0) {
                Alert.alert('提示', '请输入有效金额');
                return;
              }
              calibrateAccount(calibratingAcc.id, num, calibNote.trim());
              hapticSuccess();
              setCalibratingAcc(null);
            }}
            style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.primaryBtnText}>更新余额</Text>
          </Pressable>
        )}
      >
        <View style={styles.modalBody}>
          <Text style={[styles.fieldLbl, { color: colors.textMuted }]}>当前实际余额</Text>
          <TextInput
            value={calibVal}
            onChangeText={setCalibVal}
            keyboardType="decimal-pad"
            style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
          />
          <Text style={[styles.fieldLbl, { color: colors.textMuted, marginTop: 12 }]}>备注（可选）</Text>
          <TextInput
            value={calibNote}
            onChangeText={setCalibNote}
            placeholder="例如：银行对账"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
          />
        </View>
      </GlassSheetModal>

      {/* 新增账户液态玻璃弹窗 */}
      <GlassSheetModal
        visible={addAccOpen}
        onClose={() => setAddAccOpen(false)}
        title="新增账户"
        footer={(
          <Pressable
            onPress={() => {
              if (!newAccName.trim()) {
                Alert.alert('提示', '请输入账户名称');
                return;
              }
              addAccount({ name: newAccName.trim(), group: newAccGroup, balance: parseFloat(newAccBal) || 0 });
              hapticSuccess();
              setAddAccOpen(false);
            }}
            style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.primaryBtnText}>添加账户</Text>
          </Pressable>
        )}
      >
        <View style={styles.modalBody}>
          <Text style={[styles.fieldLbl, { color: colors.textMuted }]}>账户名称</Text>
          <TextInput
            value={newAccName}
            onChangeText={setNewAccName}
            placeholder="例如：建设银行储蓄卡、基金"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
          />

          <Text style={[styles.fieldLbl, { color: colors.textMuted, marginTop: 12 }]}>类型</Text>
          <View style={styles.groupPills}>
            {GROUPS.map((g) => {
              const sel = newAccGroup === g.key;
              return (
                <Pressable
                  key={g.key}
                  onPress={() => {
                    hapticSelection();
                    setNewAccGroup(g.key);
                  }}
                  style={[
                    styles.groupPill,
                    { backgroundColor: sel ? colors.accentSoft : colors.sheetInner, borderColor: sel ? colors.accent : colors.sheetInnerBorder },
                  ]}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '600', color: sel ? colors.accent : colors.textSecondary }}>
                    {g.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.fieldLbl, { color: colors.textMuted, marginTop: 12 }]}>当前余额</Text>
          <TextInput
            value={newAccBal}
            onChangeText={setNewAccBal}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
          />
        </View>
      </GlassSheetModal>

      <ManualEntrySheet
        visible={transferSheetOpen}
        initialMode="transfer"
        onClose={() => setTransferSheetOpen(false)}
      />

      <TransferEditSheet
        transfer={editingTransfer}
        onClose={() => setEditingTransfer(null)}
      />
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
  addAccBtn: {
    height: 34,
    paddingHorizontal: 11,
    gap: 4,
  },
  addAccText: {
    fontSize: 13,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 42,
    gap: 12,
  },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  heroHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLblRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroLbl: {
    fontSize: 13,
    fontWeight: '500',
  },
  deltaTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  heroVal: {
    fontSize: 30,
    fontWeight: '800',
    marginTop: 6,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  splitRow: {
    flexDirection: 'row',
    marginTop: 14,
    gap: 16,
  },
  splitCol: {
    flex: 1,
  },
  splitLbl: {
    fontSize: 11.5,
  },
  splitVal: {
    fontSize: 15.5,
    fontWeight: '700',
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  ratioTrack: {
    flexDirection: 'row',
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 14,
  },
  ratioLegend: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 8,
  },
  legItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  legText: {
    fontSize: 11,
  },
  trendHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  metricRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6,
  },
  metricPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  readout: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 10,
    marginTop: 6,
  },
  readCell: {
    flex: 1,
  },
  readLbl: {
    fontSize: 10.5,
  },
  readVal: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  accSection: {
    gap: 6,
  },
  secHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  secTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  secSum: {
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  listCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  accRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 11,
  },
  accBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
  },
  accBal: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  xfSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  divider: {
    position: 'absolute',
    left: 59,
    right: 14,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  emptyRow: {
    paddingVertical: 22,
    alignItems: 'center',
  },
  xferBtn: {
    height: 28,
    paddingHorizontal: 10,
    gap: 4,
  },
  xferBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalBody: {
    padding: 18,
  },
  fieldLbl: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  groupPills: {
    flexDirection: 'row',
    gap: 8,
  },
  groupPill: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
