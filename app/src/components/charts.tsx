import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient as SvgGrad, Rect, Stop } from 'react-native-svg';
import { C, GRAD } from '@/lib/theme';
import type { DayStat } from '@/lib/budget';
import { getCategory } from '@/lib/categories';
import type { CategoryId } from '@/lib/types';
import { dateLabel, money, moneyShort, weekdayShort } from '@/lib/format';
import { Bar, T, tap } from './ui';
import { Icon } from './Icon';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/* ---------- Progress ring ---------- */

export function Ring({ pct, over, size = 236, stroke = 18, children }: { pct: number; over?: boolean; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: Math.max(0, Math.min(1, pct)), duration: 900, useNativeDriver: false }).start();
  }, [pct, anim]);
  const offset = anim.interpolate({ inputRange: [0, 1], outputRange: [circ, 0] });
  const colors = over ? GRAD.bad : GRAD.brand;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Defs>
          <SvgGrad id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors[0]} />
            <Stop offset="1" stopColor={colors[1]} />
          </SvgGrad>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.card2} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="url(#ring)"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={offset}
        />
      </Svg>
      {children}
    </View>
  );
}

/* ---------- Daily bars (spent vs that day's budget) ---------- */

export function DailyBars({ days, height = 150 }: { days: DayStat[]; height?: number }) {
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => Math.max(d.spent, d.budget)));
  const n = days.length;
  const gap = n > 14 ? 3 : 8;
  const barW = n ? Math.max(4, (w - gap * (n - 1)) / n) : 0;
  const plotH = height - 4;
  const picked = sel !== null ? days[sel] : days.find((d) => d.status === 'today') ?? days[n - 1];

  return (
    <View>
      {picked ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 14 }}>
          <View>
            <T size={12} color={C.muted}>{dateLabel(picked.date)}</T>
            <T w="x" size={22} tabular>{money(picked.spent)}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T size={12} color={C.muted}>Budget {money(picked.budget)}</T>
            {picked.status === 'future' || picked.status === 'before' ? null : (
              <T w="b" size={13} color={picked.diff >= 0 ? C.good : C.bad}>
                {picked.diff >= 0 ? `▲ ${money(picked.diff)} saved` : `▼ ${money(-picked.diff)} over`}
              </T>
            )}
          </View>
        </View>
      ) : null}
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>
        {w > 0 ? (
          <Svg width={w} height={height}>
            {[0.5, 1].map((f) => (
              <Line key={f} x1={0} x2={w} y1={plotH - plotH * f} y2={plotH - plotH * f} stroke={C.line} strokeWidth={1} />
            ))}
            {days.map((d, i) => {
              const x = i * (barW + gap);
              const h = d.spent > 0 ? Math.max(4, (d.spent / max) * plotH) : 0;
              const bh = (d.budget / max) * plotH;
              const over = d.spent > d.budget + 0.5 && d.status !== 'before';
              const active = sel === i || (sel === null && d === picked);
              return (
                <React.Fragment key={d.key}>
                  {h > 0 ? (
                    <Rect
                      x={x}
                      y={plotH - h}
                      width={barW}
                      height={h + 4}
                      rx={Math.min(4, barW / 2)}
                      fill={over ? C.bad : C.accent}
                      opacity={active ? 1 : 0.55}
                    />
                  ) : null}
                  {d.budget > 0 ? (
                    <Line x1={x - 1} x2={x + barW + 1} y1={plotH - bh} y2={plotH - bh} stroke={C.text} strokeOpacity={0.55} strokeWidth={2} strokeLinecap="round" />
                  ) : null}
                </React.Fragment>
              );
            })}
            <Rect x={0} y={plotH} width={w} height={4} fill={C.bg2} />
          </Svg>
        ) : null}
        {/* Hit targets wider than the bars */}
        <View style={{ position: 'absolute', inset: 0, flexDirection: 'row' }}>
          {days.map((d, i) => (
            <Pressable
              key={d.key}
              style={{ flex: 1 }}
              onPress={() => {
                tap();
                setSel(i === sel ? null : i);
              }}
              accessibilityLabel={`${dateLabel(d.date)}: spent ${money(d.spent)} of ${money(d.budget)}`}
            />
          ))}
        </View>
      </View>
      {n <= 14 ? (
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          {days.map((d) => (
            <T key={d.key} size={11} center color={d.status === 'today' ? C.text : C.muted} w={d.status === 'today' ? 'b' : 'm'} style={{ flex: 1 }}>
              {weekdayShort(d.date).slice(0, 2)}
            </T>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
        <Legend swatch={<View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: C.accent }} />} label="Spent" />
        <Legend swatch={<View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: C.bad }} />} label="Over budget" />
        <Legend swatch={<View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: C.text, opacity: 0.6 }} />} label="Day's budget" />
      </View>
    </View>
  );
}

function Legend({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {swatch}
      <T size={12} color={C.sub}>{label}</T>
    </View>
  );
}

/* ---------- Category breakdown ---------- */

export function CategoryBars({ items, total, limit = 6, onPress }: { items: { key: CategoryId; amount: number; count: number }[]; total: number; limit?: number; onPress?: (id: CategoryId) => void }) {
  const shown = items.slice(0, limit);
  const rest = items.slice(limit);
  const restAmt = rest.reduce((s, x) => s + x.amount, 0);
  const max = Math.max(1, ...items.map((x) => x.amount));
  return (
    <View style={{ gap: 16 }}>
      {shown.map((it) => {
        const c = getCategory(it.key);
        const pct = total > 0 ? it.amount / total : 0;
        return (
          <Pressable key={it.key} onPress={onPress ? () => onPress(it.key) : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: `${c.color}22`, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 19 }}>{c.emoji}</Text>
            </View>
            <View style={{ flex: 1, gap: 7 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T w="s" size={14}>{c.label}</T>
                <T w="b" size={14} tabular>{money(it.amount)}</T>
              </View>
              <Bar pct={it.amount / max} height={6} />
              <T size={11} color={C.muted}>
                {Math.round(pct * 100)}% of spending · {it.count} {it.count === 1 ? 'spend' : 'spends'}
              </T>
            </View>
          </Pressable>
        );
      })}
      {restAmt > 0 ? (
        <T size={12} color={C.muted}>
          + {rest.length} more {rest.length === 1 ? 'category' : 'categories'} · {money(restAmt)}
        </T>
      ) : null}
    </View>
  );
}

/* ---------- Month calendar ---------- */

export function MonthCalendar({ days, selected, onSelect }: { days: DayStat[]; selected?: string; onSelect: (key: string) => void }) {
  const lead = days.length ? (days[0].date.getDay() + 6) % 7 : 0; // Monday first
  const cells = useMemo(() => [...Array(lead).fill(null), ...days], [days, lead]);
  const heads = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <View>
      <View style={{ flexDirection: 'row', marginBottom: 6 }}>
        {heads.map((h, i) => (
          <T key={i} size={11} w="b" color={C.muted} center style={{ flex: 1 }}>{h}</T>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          if (!d) return <View key={`e${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 0.82 }} />;
          const st = d.status;
          const bg = st === 'saved' || st === 'even' ? C.goodSoft : st === 'over' ? C.badSoft : 'transparent';
          const fg = st === 'saved' || st === 'even' ? C.good : st === 'over' ? C.bad : st === 'future' || st === 'before' ? C.muted : C.text;
          const isSel = selected === d.key;
          return (
            <View key={d.key} style={{ width: `${100 / 7}%`, aspectRatio: 0.82, padding: 2.5 }}>
              <Pressable
                onPress={() => {
                  tap();
                  onSelect(d.key);
                }}
                accessibilityLabel={`${dateLabel(d.date)}, spent ${money(d.spent)}${st === 'over' ? ', over budget' : st === 'saved' ? ', under budget' : ''}`}
                style={{
                  flex: 1,
                  borderRadius: 12,
                  backgroundColor: bg,
                  borderWidth: isSel || st === 'today' ? 1.5 : 0,
                  borderColor: isSel ? C.text : C.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 1,
                }}
              >
                <T w={st === 'today' ? 'x' : 'b'} size={13} color={fg}>{d.date.getDate()}</T>
                <T size={9} color={d.spent > 0 ? C.sub : 'transparent'} w="s">{d.spent > 0 ? moneyShort(d.spent) : '·'}</T>
              </Pressable>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
        <Legend swatch={<Icon name="up" size={13} color={C.good} stroke={2.4} />} label="Under budget" />
        <Legend swatch={<Icon name="down" size={13} color={C.bad} stroke={2.4} />} label="Over budget" />
        <Legend swatch={<View style={{ width: 12, height: 12, borderRadius: 4, borderWidth: 1.5, borderColor: C.accent }} />} label="Today" />
      </View>
    </View>
  );
}
