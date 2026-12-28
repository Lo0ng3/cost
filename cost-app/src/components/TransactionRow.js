import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getCategoryMeta, getTxLedgers } from '../data/defaults';
import { rawMoney } from '../utils/format';
import { useTheme } from '../theme/ThemeProvider';

// 纯净实色卡片内的交易行（细项金额始终清晰可见，点击即可修改）
export default function TransactionRow({
  item,
  customCatMeta,
  customSubMeta,
  showLedgerTag = false,
  isLast = false,
  onPress,
}) {
  const { colors } = useTheme();
  const meta = getCategoryMeta(item.cat1, item.cat2, customCatMeta, customSubMeta);
  const title = item.cat2 ? `${item.cat1} · ${item.cat2}` : item.cat1;
  const sub = item.note || (item.time ? item.time.slice(0, 5) : '');
  const isIncome = item.type === 'income';
  const amountText = `${isIncome ? '+' : '-'}${rawMoney(item.amount)}`;
  const ledgers = getTxLedgers(item);
  const badgeLedgers = showLedgerTag
    ? ledgers.filter((l) => l !== '总账本')
    : (ledgers.length > 1 ? ledgers : []);

  return (
    <Pressable
      onPress={() => onPress?.(item)}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.sunken },
      ]}
    >
      <View style={[styles.badge, { backgroundColor: meta.bg }]}>
        <Text style={styles.emoji}>{meta.emoji}</Text>
      </View>

      <View style={styles.mid}>
        <View style={styles.titleLine}>
          <Text style={[styles.title, { color: colors.textStrong }]} numberOfLines={1}>
            {title}
          </Text>
          {badgeLedgers.map((lg) => (
            <View key={lg} style={[styles.tag, { backgroundColor: colors.accentSoft }]}>
              <Text style={[styles.tagText, { color: colors.accent }]}>{lg}</Text>
            </View>
          ))}
          {!item.includeStats ? (
            <View style={[styles.tag, { backgroundColor: colors.sunken }]}>
              <Text style={[styles.tagText, { color: colors.textMuted }]}>不计收支</Text>
            </View>
          ) : null}
        </View>
        {sub ? (
          <Text style={[styles.sub, { color: colors.textMuted }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>

      <View style={styles.right}>
        <Text
          style={[
            styles.amount,
            { color: isIncome ? colors.green : colors.textStrong },
            !item.includeStats && styles.excluded,
          ]}
        >
          {amountText}
        </Text>
        <Text style={[styles.account, { color: colors.textMuted }]} numberOfLines={1}>
          {item.account || '无账户'}
        </Text>
      </View>

      {!isLast ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 11,
  },
  badge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: {
    fontSize: 18,
  },
  mid: {
    flex: 1,
    minWidth: 0,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  tag: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  sub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  right: {
    alignItems: 'flex-end',
  },
  amount: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  excluded: {
    opacity: 0.45,
    textDecorationLine: 'line-through',
  },
  account: {
    fontSize: 10.5,
    marginTop: 2,
    maxWidth: 94,
  },
  divider: {
    position: 'absolute',
    left: 63,
    right: 14,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
