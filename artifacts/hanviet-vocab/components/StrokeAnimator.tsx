import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
  Easing,
  runOnJS,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Path, G, Rect } from "react-native-svg";
import { useColors } from "@/hooks/useColors";

const AnimatedPath = Animated.createAnimatedComponent(Path);

const HANZI_SIZE = 1024;
const DISPLAY_SIZE = 200;
const STROKE_DURATION = 550;
const DELAY_BETWEEN = 100;

interface StrokeData {
  strokes: string[];
  medians: number[][][];
}

const dataCache: Record<string, StrokeData | null> = {};

async function fetchCharData(char: string): Promise<StrokeData | null> {
  if (char in dataCache) return dataCache[char];
  try {
    const res = await fetch(
      `https://cdn.jsdelivr.net/npm/hanzi-writer-data@latest/${encodeURIComponent(char)}.json`
    );
    dataCache[char] = res.ok ? await res.json() : null;
  } catch {
    dataCache[char] = null;
  }
  return dataCache[char];
}

function estimatePathLength(path: string): number {
  const nums = path.match(/-?\d+\.?\d*/g)?.map(Number) ?? [];
  let len = 0;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    len += Math.sqrt(nums[i] ** 2 + nums[i + 1] ** 2);
  }
  return Math.max(len, 800);
}

interface SingleStrokeProps {
  d: string;
  progress: SharedValue<number>;
  strokeColor: string;
  outlineColor: string;
  isRevealed: boolean;
}

function SingleStroke({ d, progress, strokeColor, outlineColor, isRevealed }: SingleStrokeProps) {
  const pathLen = estimatePathLength(d);
  const animProps = useAnimatedProps(() => ({
    strokeDashoffset: pathLen * (1 - progress.value),
    fillOpacity: isRevealed ? 1 : progress.value,
  }));
  return (
    <AnimatedPath
      d={d}
      fill={isRevealed ? strokeColor : strokeColor}
      stroke={strokeColor}
      strokeWidth={0}
      strokeDasharray={[pathLen, pathLen]}
      animatedProps={animProps}
    />
  );
}

interface CharPanelProps {
  data: StrokeData;
  playing: boolean;
  revealed: boolean;
  onDone: () => void;
  strokeColor: string;
  outlineColor: string;
}

function CharPanel({ data, playing, revealed, onDone, strokeColor, outlineColor }: CharPanelProps) {
  const progresses = useRef<SharedValue<number>[]>([]);

  // Initialise shared values once per mount
  if (progresses.current.length !== data.strokes.length) {
    progresses.current = data.strokes.map(() => ({
      value: revealed ? 1 : 0,
    } as SharedValue<number>));
  }

  // We use a separate hook-safe initialiser
  const sharedVals = useRef(
    data.strokes.map(() => useSharedValue(0)) // eslint-disable-line react-hooks/rules-of-hooks
  ).current;

  useEffect(() => {
    if (revealed) {
      sharedVals.forEach((p) => { p.value = 1; });
      return;
    }
    sharedVals.forEach((p) => { p.value = 0; });
    if (!playing) return;

    sharedVals.forEach((p, i) => {
      const delay = i * (STROKE_DURATION + DELAY_BETWEEN);
      const isLast = i === sharedVals.length - 1;
      p.value = withDelay(
        delay,
        withTiming(
          1,
          { duration: STROKE_DURATION, easing: Easing.out(Easing.cubic) },
          (finished) => { if (finished && isLast) runOnJS(onDone)(); }
        )
      );
    });
  }, [playing, revealed]);

  return (
    <Svg
      width={DISPLAY_SIZE}
      height={DISPLAY_SIZE}
      viewBox={`0 0 ${HANZI_SIZE} ${HANZI_SIZE}`}
    >
      <G transform={`scale(1, -1) translate(0, -${HANZI_SIZE})`}>
        {data.strokes.map((d, i) => (
          <Path key={`out-${i}`} d={d} fill={outlineColor} fillOpacity={0.12} />
        ))}
        {data.strokes.map((d, i) => (
          <SingleStroke
            key={`s-${i}`}
            d={d}
            progress={sharedVals[i]}
            strokeColor={strokeColor}
            outlineColor={outlineColor}
            isRevealed={revealed}
          />
        ))}
      </G>
    </Svg>
  );
}

interface Props {
  hanzi: string;
}

export default function StrokeAnimator({ hanzi }: Props) {
  const colors = useColors();
  const chars = Array.from(hanzi).filter((c) =>
    /[\u4e00-\u9fff\u3400-\u4dbf\u20000-\u2a6df]/.test(c)
  );

  const [charDataMap, setCharDataMap] = useState<Record<string, StrokeData | null>>({});
  const [loading, setLoading] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [done, setDone] = useState(false);

  // Fetch all character data upfront
  useEffect(() => {
    if (chars.length === 0) return;
    let cancelled = false;
    setLoading(true);
    setPlaying(false);
    setCurrentIdx(0);
    setDone(false);

    Promise.all(chars.map(async (ch) => ({ ch, data: await fetchCharData(ch) }))).then(
      (results) => {
        if (cancelled) return;
        const map: Record<string, StrokeData | null> = {};
        results.forEach(({ ch, data }) => { map[ch] = data; });
        setCharDataMap(map);
        setLoading(false);
        setTimeout(() => setPlaying(true), 300);
      }
    );
    return () => { cancelled = true; };
  }, [hanzi]);

  const handleDone = () => setDone(true);

  const goTo = (idx: number) => {
    setCurrentIdx(idx);
    setDone(false);
    setPlaying(false);
    setTimeout(() => setPlaying(true), 80);
  };

  const handleReplay = () => {
    setDone(false);
    setPlaying(false);
    setTimeout(() => setPlaying(true), 80);
  };

  if (chars.length === 0) return null;

  const currentChar = chars[currentIdx];
  const currentData = charDataMap[currentChar];

  return (
    <View style={styles.wrapper}>
      {/* Character selector tabs — only show if > 1 char */}
      {chars.length > 1 && (
        <View style={styles.tabRow}>
          {chars.map((ch, i) => {
            const active = i === currentIdx;
            return (
              <Pressable
                key={`${ch}-${i}`}
                style={[
                  styles.tab,
                  {
                    backgroundColor: active ? colors.primary : colors.muted,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => goTo(i)}
              >
                <Text
                  style={[
                    styles.tabText,
                    { color: active ? "#FFF" : colors.text },
                  ]}
                >
                  {ch}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Main display area */}
      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
            Đang tải dữ liệu nét chữ...
          </Text>
        </View>
      ) : (
        <>
          <View
            style={[
              styles.charBox,
              {
                borderColor: `${colors.primary}40`,
                backgroundColor: colors.background,
              },
            ]}
          >
            {currentData ? (
              <CharPanel
                key={`${currentChar}-${currentIdx}`}
                data={currentData}
                playing={playing}
                revealed={done}
                onDone={handleDone}
                strokeColor={colors.primary}
                outlineColor={colors.mutedForeground}
              />
            ) : (
              <View style={styles.noDataInner}>
                <Text style={[styles.noDataChar, { color: colors.mutedForeground }]}>
                  {currentChar}
                </Text>
                <Text style={[styles.noDataHint, { color: colors.mutedForeground }]}>
                  Không có dữ liệu nét
                </Text>
              </View>
            )}
          </View>

          {/* Stroke count + position indicator */}
          <View style={styles.metaRow}>
            {currentData && (
              <View style={[styles.badge, { backgroundColor: `${colors.primary}18` }]}>
                <Text style={[styles.badgeText, { color: colors.primary }]}>
                  {currentData.strokes.length} nét
                </Text>
              </View>
            )}
            {chars.length > 1 && (
              <Text style={[styles.posText, { color: colors.mutedForeground }]}>
                {currentIdx + 1} / {chars.length}
              </Text>
            )}
          </View>

          {/* Navigation + replay */}
          <View style={styles.controls}>
            {chars.length > 1 && (
              <Pressable
                style={[
                  styles.navBtn,
                  {
                    backgroundColor: colors.muted,
                    opacity: currentIdx === 0 ? 0.35 : 1,
                  },
                ]}
                onPress={() => currentIdx > 0 && goTo(currentIdx - 1)}
                disabled={currentIdx === 0}
              >
                <Text style={[styles.navBtnText, { color: colors.text }]}>‹</Text>
              </Pressable>
            )}

            <Pressable
              style={[styles.replayBtn, { backgroundColor: colors.primary }]}
              onPress={handleReplay}
            >
              <Text style={styles.replayText}>▶ Phát lại</Text>
            </Pressable>

            {chars.length > 1 && (
              <Pressable
                style={[
                  styles.navBtn,
                  {
                    backgroundColor: colors.muted,
                    opacity: currentIdx === chars.length - 1 ? 0.35 : 1,
                  },
                ]}
                onPress={() => currentIdx < chars.length - 1 && goTo(currentIdx + 1)}
                disabled={currentIdx === chars.length - 1}
              >
                <Text style={[styles.navBtnText, { color: colors.text }]}>›</Text>
              </Pressable>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    padding: 16,
    alignItems: "center",
    gap: 14,
  },
  tabRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  tab: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1.5,
  },
  tabText: {
    fontSize: 22,
    fontWeight: "700",
  },
  loadingBox: {
    paddingVertical: 32,
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
  },
  charBox: {
    width: DISPLAY_SIZE + 24,
    height: DISPLAY_SIZE + 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    borderWidth: 2,
  },
  noDataInner: {
    alignItems: "center",
    gap: 8,
  },
  noDataChar: {
    fontSize: 64,
    fontWeight: "700",
  },
  noDataHint: {
    fontSize: 12,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: "700",
  },
  posText: {
    fontSize: 13,
    fontWeight: "600",
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  navBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
  },
  navBtnText: {
    fontSize: 28,
    fontWeight: "300",
    lineHeight: 32,
  },
  replayBtn: {
    paddingHorizontal: 28,
    paddingVertical: 11,
    borderRadius: 22,
  },
  replayText: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
