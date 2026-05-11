import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { useVocabulary } from "@/context/VocabularyContext";

type Period = "day" | "week" | "month" | "all";
type QuizMode = "meaning" | "hanzi" | "pinyin";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function QuizOptionCard({
  icon,
  title,
  desc,
  active,
  onPress,
}: {
  icon: string;
  title: string;
  desc: string;
  active: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const scale = useSharedValue(1);
  const aStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      style={[aStyle]}
      onPressIn={() => { scale.value = withSpring(0.96); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={onPress}
    >
      <View
        style={[
          styles.optionCard,
          {
            backgroundColor: active ? `${colors.primary}15` : colors.card,
            borderColor: active ? colors.primary : colors.border,
          },
        ]}
      >
        <View style={[styles.optionIcon, { backgroundColor: active ? colors.primary : colors.muted }]}>
          <Ionicons name={icon as any} size={20} color={active ? "#FFF" : colors.mutedForeground} />
        </View>
        <View style={styles.optionText}>
          <Text style={[styles.optionTitle, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.optionDesc, { color: colors.mutedForeground }]}>{desc}</Text>
        </View>
        {active && <Ionicons name="checkmark-circle" size={22} color={colors.primary} />}
      </View>
    </AnimatedPressable>
  );
}

export default function QuizScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { words, sources, getWordsForQuiz } = useVocabulary();

  const [period, setPeriod] = useState<Period>("all");
  const [mode, setMode] = useState<QuizMode>("meaning");
  const [sourceId, setSourceId] = useState<string | null>(null);

  const periodMap: Record<Period, "day" | "week" | "month" | undefined> = {
    day: "day", week: "week", month: "month", all: undefined,
  };

  const quizWords = getWordsForQuiz(sourceId ?? undefined, periodMap[period]);

  const startQuiz = () => {
    if (quizWords.length < 2) {
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: "/quiz-session",
      params: {
        wordIds: quizWords.slice(0, 20).map((w) => w.id).join(","),
        mode,
      },
    });
  };

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topPad + 16 }]}
      showsVerticalScrollIndicator={false}
    >
      <Animated.View entering={FadeInDown.duration(300)}>
        <Text style={[styles.title, { color: colors.text }]}>Luyện tập</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {words.length} từ vựng sẵn sàng
        </Text>
      </Animated.View>

      {/* Period Selection */}
      <Animated.View entering={FadeInDown.duration(300).delay(100)}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Chọn thời gian</Text>
        <View style={styles.periodRow}>
          {([
            { val: "day", label: "Hôm nay" },
            { val: "week", label: "Tuần này" },
            { val: "month", label: "Tháng này" },
            { val: "all", label: "Tất cả" },
          ] as { val: Period; label: string }[]).map(({ val, label }) => {
            const active = period === val;
            return (
              <Pressable
                key={val}
                style={[
                  styles.periodBtn,
                  { backgroundColor: active ? colors.primary : colors.muted },
                ]}
                onPress={() => setPeriod(val)}
              >
                <Text style={[styles.periodBtnText, { color: active ? "#FFF" : colors.mutedForeground }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>

      {/* Source Selection */}
      {sources.length > 0 && (
        <Animated.View entering={FadeInDown.duration(300).delay(150)}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Theo nguồn</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Pressable
              style={[
                styles.sourceChip,
                { backgroundColor: !sourceId ? colors.primary : colors.muted },
              ]}
              onPress={() => setSourceId(null)}
            >
              <Text style={[styles.sourceChipText, { color: !sourceId ? "#FFF" : colors.mutedForeground }]}>
                Tất cả
              </Text>
            </Pressable>
            {sources.map((src) => {
              const active = sourceId === src.id;
              return (
                <Pressable
                  key={src.id}
                  style={[
                    styles.sourceChip,
                    { backgroundColor: active ? colors.primary : colors.muted },
                  ]}
                  onPress={() => setSourceId(active ? null : src.id)}
                >
                  <Text style={[styles.sourceChipText, { color: active ? "#FFF" : colors.mutedForeground }]}>
                    {src.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      )}

      {/* Quiz Mode */}
      <Animated.View entering={FadeInDown.duration(300).delay(200)}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Kiểu kiểm tra</Text>
        <View style={styles.modeList}>
          <QuizOptionCard
            icon="language-outline"
            title="Chữ → Nghĩa"
            desc="Xem chữ Hán, chọn nghĩa tiếng Việt"
            active={mode === "meaning"}
            onPress={() => setMode("meaning")}
          />
          <QuizOptionCard
            icon="text-outline"
            title="Nghĩa → Chữ"
            desc="Xem nghĩa tiếng Việt, chọn chữ Hán"
            active={mode === "hanzi"}
            onPress={() => setMode("hanzi")}
          />
          <QuizOptionCard
            icon="musical-notes-outline"
            title="Chữ → Pinyin"
            desc="Xem chữ Hán, chọn cách đọc pinyin"
            active={mode === "pinyin"}
            onPress={() => setMode("pinyin")}
          />
        </View>
      </Animated.View>

      {/* Ready state */}
      <Animated.View entering={FadeInDown.duration(300).delay(300)}>
        <View style={[styles.readyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.readyRow}>
            <View>
              <Text style={[styles.readyCount, { color: colors.primary }]}>
                {Math.min(quizWords.length, 20)}
              </Text>
              <Text style={[styles.readyLabel, { color: colors.mutedForeground }]}>
                từ sẽ kiểm tra
              </Text>
            </View>
            <View style={[styles.readyDivider, { backgroundColor: colors.border }]} />
            <View>
              <Text style={[styles.readyCount, { color: colors.secondary }]}>
                {quizWords.filter((w) => w.incorrectCount > 0).length}
              </Text>
              <Text style={[styles.readyLabel, { color: colors.mutedForeground }]}>
                từ khó
              </Text>
            </View>
            <View style={[styles.readyDivider, { backgroundColor: colors.border }]} />
            <View>
              <Text style={[styles.readyCount, { color: colors.accent }]}>
                {quizWords.filter((w) => w.reviewCount === 0).length}
              </Text>
              <Text style={[styles.readyLabel, { color: colors.mutedForeground }]}>
                từ mới
              </Text>
            </View>
          </View>
        </View>

        <Pressable
          style={[
            styles.startBtn,
            { backgroundColor: quizWords.length >= 2 ? colors.primary : colors.muted },
          ]}
          onPress={startQuiz}
          disabled={quizWords.length < 2}
        >
          <Ionicons name="play" size={20} color="#FFF" />
          <Text style={styles.startBtnText}>
            {quizWords.length < 2 ? "Cần ít nhất 2 từ" : "Bắt đầu luyện tập"}
          </Text>
        </Pressable>
      </Animated.View>

      <View style={{ height: Platform.OS === "web" ? 34 : 100 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  title: { fontSize: 32, fontWeight: "700" },
  subtitle: { fontSize: 14, fontWeight: "500", marginBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: "700", marginBottom: 10 },
  periodRow: { flexDirection: "row", gap: 8, marginBottom: 20, flexWrap: "wrap" },
  periodBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  periodBtnText: { fontSize: 13, fontWeight: "600" },
  modeList: { gap: 10, marginBottom: 24 },
  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  optionIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  optionText: { flex: 1 },
  optionTitle: { fontSize: 15, fontWeight: "700" },
  optionDesc: { fontSize: 13, marginTop: 2 },
  sourceChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    marginRight: 8,
    marginBottom: 16,
  },
  sourceChipText: { fontSize: 13, fontWeight: "600" },
  readyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    marginBottom: 16,
  },
  readyRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
  },
  readyCount: { fontSize: 32, fontWeight: "800", textAlign: "center" },
  readyLabel: { fontSize: 12, fontWeight: "500", textAlign: "center", marginTop: 2 },
  readyDivider: { width: 1, height: 40 },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 16,
  },
  startBtnText: { color: "#FFF", fontSize: 17, fontWeight: "700" },
});
