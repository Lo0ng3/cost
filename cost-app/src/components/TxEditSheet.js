import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import GlassSheetModal from './GlassSheetModal';
import NativeMenuButton from './NativeMenuButton';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { formatLedgerPillLabel, getTxLedgers } from '../data/defaults';
import { hapticSuccess } from '../utils/haptics';

export function TxEditSheet({ transaction, onClose }) {
  const { colors } = useTheme();
  const { state, updateTransaction, deleteTransaction } = useCost();

  const [amountStr, setAmountStr] = useState('');
  const [cat1, setCat1] = useState('');
  const [cat2, setCat2] = useState('');
  const [account, setAccount] = useState('');
  const [ledgers, setLedgers] = useState(['总账本']);
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [includeStats, setIncludeStats] = useState(true);

  useEffect(() => {
    if (!transaction) return;
    setAmountStr(String(transaction.amount ?? ''));
    setCat1(transaction.cat1 || '');
    setCat2(transaction.cat2 || '');
    setAccount(transaction.account || '');
    setLedgers(getTxLedgers(transaction));
    setDate(transaction.date || '');
    setNote(transaction.note || '');
    setIncludeStats(transaction.includeStats !== false);
  }, [transaction]);

  const toggleLedger = (id) => {
    setLedgers((prev) => {
      if (prev.includes(id)) return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      return [...prev, id];
    });
  };

  const type = transaction?.type || 'expense';
  const catNames = Object.keys(state.categories[type] || {});
  const subs = state.categories[type]?.[cat1] || [];

  const handleSave = () => {
    const amt = parseFloat(amountStr);
    if (!(amt > 0)) {
      Alert.alert('提示', '请输入有效金额');
      return;
    }
    updateTransaction(transaction.id, {
      amount: amt,
      cat1,
      cat2,
      account,
      ledger: ledgers[0] || '总账本',
      ledgers,
      date: date.trim() || transaction.date,
      note: note.trim(),
      includeStats,
    });
    hapticSuccess();
    onClose?.();
  };

  const handleDelete = () => {
    Alert.alert('删除交易', '确定要删除这笔记录吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          deleteTransaction(transaction.id);
          onClose?.();
        },
      },
    ]);
  };

  return (
    <GlassSheetModal
      visible={!!transaction}
      onClose={onClose}
      title="编辑交易"
      footer={(
        <View style={styles.footRow}>
          <Pressable onPress={handleDelete} style={[styles.delBtn, { backgroundColor: colors.dangerSoft }]}>
            <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 14 }}>删除</Text>
          </Pressable>
          <Pressable onPress={handleSave} style={[styles.saveBtn, { backgroundColor: colors.accent }]}>
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>保存</Text>
          </Pressable>
        </View>
      )}
    >
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Text style={[styles.lbl, { color: colors.textMuted }]}>金额</Text>
        <View style={[styles.amtBox, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
          <Text style={[styles.yen, { color: colors.textSecondary }]}>¥</Text>
          <TextInput
            value={amountStr}
            onChangeText={setAmountStr}
            keyboardType="decimal-pad"
            style={[styles.amtInput, { color: colors.textStrong }]}
          />
        </View>

        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>一级分类</Text>
            <NativeMenuButton
              items={catNames.map((c) => ({ id: c, title: c, selected: cat1 === c }))}
              onSelect={(v) => { setCat1(v); setCat2(''); }}
              cornerRadius={12}
              style={styles.menuBtn}
            >
              <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{cat1}</Text>
              <NativeIcon name="chevron.down" fallback={ChevronDown} size={13} color={colors.textMuted} />
            </NativeMenuButton>
          </View>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>二级分类</Text>
            <NativeMenuButton
              items={[{ id: '', title: '无二级', selected: !cat2 }, ...subs.map((s) => ({ id: s, title: s, selected: cat2 === s }))]}
              onSelect={setCat2}
              cornerRadius={12}
              style={styles.menuBtn}
            >
              <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{cat2 || '无二级'}</Text>
              <NativeIcon name="chevron.down" fallback={ChevronDown} size={13} color={colors.textMuted} />
            </NativeMenuButton>
          </View>
        </View>

        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>账户</Text>
            <NativeMenuButton
              items={[{ id: '', title: '无账户', selected: !account }, ...state.accounts.map((a) => ({ id: a.name, title: a.name, selected: account === a.name }))]}
              onSelect={setAccount}
              cornerRadius={12}
              style={styles.menuBtn}
            >
              <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{account || '无账户'}</Text>
              <NativeIcon name="chevron.down" fallback={ChevronDown} size={13} color={colors.textMuted} />
            </NativeMenuButton>
          </View>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>账本（可多选）</Text>
            <NativeMenuButton
              items={state.ledgers.map((l) => ({ id: l.id, title: l.name, symbol: 'book.closed', selected: ledgers.includes(l.id) }))}
              menuTitle="归属账本（可多选）"
              multiSelect
              onSelect={toggleLedger}
              cornerRadius={12}
              style={styles.menuBtn}
            >
              <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{formatLedgerPillLabel(ledgers)}</Text>
              <NativeIcon name="chevron.down" fallback={ChevronDown} size={13} color={colors.textMuted} />
            </NativeMenuButton>
          </View>
        </View>

        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>日期</Text>
            <TextInput
              value={date}
              onChangeText={setDate}
              style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
            />
          </View>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>备注</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="可选"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]}
            />
          </View>
        </View>

        <View style={[styles.switchRow, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
          <Text style={[styles.switchLbl, { color: colors.textStrong }]}>计入收支</Text>
          <Switch value={includeStats} onValueChange={setIncludeStats} />
        </View>
      </ScrollView>
    </GlassSheetModal>
  );
}

export function TransferEditSheet({ transfer, onClose }) {
  const { colors } = useTheme();
  const { state, updateTransfer, deleteTransfer } = useCost();

  const [amountStr, setAmountStr] = useState('');
  const [fromAccount, setFromAccount] = useState('');
  const [toAccount, setToAccount] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!transfer) return;
    setAmountStr(String(transfer.amount ?? ''));
    setFromAccount(transfer.fromAccount || '');
    setToAccount(transfer.toAccount || '');
    setDate(transfer.date || '');
    setNote(transfer.note || '');
  }, [transfer]);

  const accOpts = (cur) => [
    { id: '', title: '无', selected: !cur },
    ...state.accounts.map((a) => ({ id: a.name, title: a.name, selected: cur === a.name })),
  ];

  return (
    <GlassSheetModal
      visible={!!transfer}
      onClose={onClose}
      title={transfer?.type === 'transfer' ? '编辑互转' : '编辑校准'}
      footer={(
        <View style={styles.footRow}>
          <Pressable
            onPress={() => {
              deleteTransfer(transfer.id);
              onClose?.();
            }}
            style={[styles.delBtn, { backgroundColor: colors.dangerSoft }]}
          >
            <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 14 }}>删除</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              const amt = parseFloat(amountStr);
              if (!(amt > 0)) return;
              updateTransfer(transfer.id, { amount: amt, fromAccount, toAccount, date, note: note.trim() });
              hapticSuccess();
              onClose?.();
            }}
            style={[styles.saveBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>保存</Text>
          </Pressable>
        </View>
      )}
    >
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Text style={[styles.lbl, { color: colors.textMuted }]}>金额</Text>
        <View style={[styles.amtBox, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
          <Text style={[styles.yen, { color: colors.textSecondary }]}>¥</Text>
          <TextInput value={amountStr} onChangeText={setAmountStr} keyboardType="decimal-pad" style={[styles.amtInput, { color: colors.textStrong }]} />
        </View>
        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>转出账户</Text>
            <NativeMenuButton items={accOpts(fromAccount)} onSelect={setFromAccount} cornerRadius={12} style={styles.menuBtn}>
              <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{fromAccount || '无'}</Text>
              <NativeIcon name="chevron.down" fallback={ChevronDown} size={13} color={colors.textMuted} />
            </NativeMenuButton>
          </View>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>转入账户</Text>
            <NativeMenuButton items={accOpts(toAccount)} onSelect={setToAccount} cornerRadius={12} style={styles.menuBtn}>
              <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{toAccount || '无'}</Text>
              <NativeIcon name="chevron.down" fallback={ChevronDown} size={13} color={colors.textMuted} />
            </NativeMenuButton>
          </View>
        </View>
        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>日期</Text>
            <TextInput value={date} onChangeText={setDate} style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]} />
          </View>
          <View style={styles.col}>
            <Text style={[styles.lbl, { color: colors.textMuted }]}>备注</Text>
            <TextInput value={note} onChangeText={setNote} style={[styles.input, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder, color: colors.textStrong }]} />
          </View>
        </View>
      </ScrollView>
    </GlassSheetModal>
  );
}

const styles = StyleSheet.create({
  body: {
    padding: 18,
    gap: 12,
  },
  lbl: {
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 5,
  },
  amtBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    height: 52,
    gap: 6,
  },
  yen: {
    fontSize: 22,
    fontWeight: '700',
  },
  amtInput: {
    flex: 1,
    fontSize: 24,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
  },
  menuBtn: {
    height: 40,
    paddingHorizontal: 11,
  },
  menuText: {
    fontSize: 13.5,
    fontWeight: '500',
    marginRight: 4,
    maxWidth: 116,
  },
  input: {
    height: 40,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    fontSize: 13.5,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  switchLbl: {
    fontSize: 14,
    fontWeight: '600',
  },
  footRow: {
    flexDirection: 'row',
    gap: 10,
  },
  delBtn: {
    height: 46,
    paddingHorizontal: 22,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flex: 1,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
