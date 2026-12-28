import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { fmtMoney, rawMoney } from '../utils/format';

export function DonutChart({ items = [], total = 0, centerLabel = '', hideTotal = false, palette = [] }) {
  const { colors } = useTheme();
  const size = 128;
  const cx = size / 2;
  const cy = size / 2;
  const r = 45;
  const C = 2 * Math.PI * r;

  let offset = 0;
  const segments = items.slice(0, 7).map((it, idx) => {
    const frac = total > 0 ? it.sum / total : 0;
    const len = Math.max(0, frac * C - (items.length > 1 ? 1.8 : 0));
    const col = palette[idx % palette.length] || colors.accent;
    const seg = {
      key: it.label + idx,
      col,
      len,
      offset,
      label: it.label,
      pct: (frac * 100).toFixed(frac * 100 >= 10 ? 1 : 2),
    };
    offset += frac * C;
    return seg;
  });

  return (
    <View style={styles.donutWrap}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle cx={cx} cy={cy} r={r} fill="none" stroke={colors.sunken} strokeWidth={16} />
          {segments.map((s) => (
            <Circle
              key={s.key}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={s.col}
              strokeWidth={16}
              strokeDasharray={`${s.len.toFixed(2)} ${(C - s.len).toFixed(2)}`}
              strokeDashoffset={(-s.offset).toFixed(2)}
              origin={`${cx}, ${cy}`}
              rotation={-90}
            />
          ))}
        </Svg>
        <View pointerEvents="none" style={styles.donutCenter}>
          <Text style={[styles.donutSub, { color: colors.textMuted }]}>{centerLabel}</Text>
          <Text style={[styles.donutTotal, { color: colors.textStrong }]} numberOfLines={1} adjustsFontSizeToFit>
            {fmtMoney(total, hideTotal)}
          </Text>
        </View>
      </View>

      <View style={styles.legend}>
        {segments.length ? segments.slice(0, 5).map((s) => (
          <View key={s.key} style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: s.col }]} />
            <Text style={[styles.legendLabel, { color: colors.textSecondary }]} numberOfLines={1}>{s.label}</Text>
            <Text style={[styles.legendPct, { color: colors.textStrong }]}>{s.pct}%</Text>
          </View>
        )) : (
          <Text style={[styles.legendLabel, { color: colors.textMuted }]}>暂无数据</Text>
        )}
      </View>
    </View>
  );
}

export function AssetTrendChart({
  data = [],
  metric = 'net',
  selectedIndex = null,
  onSelectIndex,
  width = 310,
  height = 152,
}) {
  const { colors } = useTheme();
  if (!data.length) return null;

  const vals = data.map((d) => Number(d[metric] || 0));
  const maxV = Math.max(...vals, 100);
  const minV = metric === 'debt' ? 0 : Math.min(...vals) * 0.92;
  const span = Math.max(1, maxV - minV);

  const padL = 12;
  const padR = 12;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const stepX = data.length > 1 ? plotW / (data.length - 1) : 0;

  const pts = data.map((item, i) => ({
    x: padL + i * stepX,
    y: padT + plotH - ((vals[i] - minV) / span) * plotH,
    item,
    val: vals[i],
  }));

  const strokeMap = { net: colors.accent, assets: colors.green, debt: colors.danger };
  const stroke = strokeMap[metric] || colors.accent;

  let lineD = '';
  pts.forEach((p, i) => {
    if (i === 0) lineD += `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    else {
      const prev = pts[i - 1];
      const cx = ((prev.x + p.x) / 2).toFixed(1);
      lineD += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }
  });
  const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const activeIdx = selectedIndex != null && selectedIndex < data.length ? selectedIndex : data.length - 1;
  const activePt = pts[activeIdx];

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id="assetAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={stroke} stopOpacity={0.22} />
          <Stop offset="100%" stopColor={stroke} stopOpacity={0.01} />
        </LinearGradient>
      </Defs>
      {[0, 0.5, 1].map((r) => (
        <Line
          key={r}
          x1={padL}
          y1={padT + plotH * r}
          x2={width - padR}
          y2={padT + plotH * r}
          stroke={colors.border}
          strokeDasharray="3 3"
        />
      ))}
      <Path d={areaD} fill="url(#assetAreaGrad)" />
      <Path d={lineD} fill="none" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" />
      <Line
        x1={activePt.x}
        y1={padT}
        x2={activePt.x}
        y2={padT + plotH}
        stroke={stroke}
        strokeOpacity={0.35}
        strokeDasharray="2 3"
      />
      {pts.map((p, i) => {
        const isSel = i === activeIdx;
        const showLabel = data.length <= 6 || i % 2 === 0 || i === data.length - 1;
        return (
          <React.Fragment key={p.item.ym}>
            <Circle
              cx={p.x}
              cy={p.y}
              r={15}
              fill="transparent"
              onPress={() => onSelectIndex?.(i)}
            />
            <Circle
              cx={p.x}
              cy={p.y}
              r={isSel ? 5 : 2.8}
              fill={isSel ? stroke : colors.card}
              stroke={stroke}
              strokeWidth={isSel ? 2.4 : 1.8}
              onPress={() => onSelectIndex?.(i)}
            />
            {showLabel ? (
              <SvgText
                x={p.x}
                y={height - 6}
                textAnchor="middle"
                fontSize={10}
                fontWeight={isSel ? '700' : '500'}
                fill={isSel ? stroke : colors.textMuted}
              >
                {p.item.label}
              </SvgText>
            ) : null}
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

const styles = StyleSheet.create({
  donutWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginVertical: 6,
  },
  donutCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: 80,
  },
  donutSub: {
    fontSize: 10,
    fontWeight: '500',
  },
  donutTotal: {
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  legend: {
    flex: 1,
    gap: 7,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 3,
  },
  legendLabel: {
    flex: 1,
    fontSize: 12,
  },
  legendPct: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
