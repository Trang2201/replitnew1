import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { useVocabulary } from "@/context/VocabularyContext";

const HSK_COLORS: Record<number, string> = {
  1: "#22C55E", 2: "#84CC16", 3: "#EAB308", 4: "#F97316",
  5: "#EF4444", 6: "#DC2626", 7: "#9333EA", 8: "#7C3AED", 9: "#1D4ED8",
};

function StatCard({ icon, value, label, color }: { icon: string; value: string; label: string; color: string }) {
  const colors = useColors();
  return (
    <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.statIcon, { backgroundColor: `${color}22` }]}>
        <Ionicons name={icon as any} size={22} color={color} />
      </View>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{label}</Text>
    </View>
  );
}

export default function StatsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { words, quizHistory } = useVocabulary();

  const stats = useMemo(() => {
    const totalWords = words.length;
    const reviewedWords = words.filter((w) => w.reviewCount > 0).length;
    const totalCorrect = words.reduce((s, w) => s + w.correctCount, 0);
    const totalReviews = words.reduce((s, w) => s + w.reviewCount, 0);
    const accuracy = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayQuizzes = quizHistory.filter(
      (q) => new Date(q.timestamp) >= today
    ).length;

    const hskCounts: Record<number, number> = {};
    for (let i = 1; i <= 9; i++) {
      hskCounts[i] = words.filter((w) => w.hskLevel === i).length;
    }

    const maxHsk = Math.max(...Object.values(hskCounts), 1);

    const difficultWords = [...words]
      .filter((w) => w.reviewCount >= 2)
      .sort((a, b) => {
        const ratioA = a.reviewCount > 0 ? a.correctCount / a.reviewCount : 0;
        const ratioB = b.reviewCount > 0 ? b.correctCount / b.reviewCount : 0;
        return ratioA - ratioB;
      })
      .slice(0, 5);

    return { totalWords, reviewedWords, accuracy, todayQuizzes, hskCounts, maxHsk, difficultWords };
  }, [words, quizHistory]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topPad + 16 }]}
      showsVerticalScrollIndicator={false}
    >
      <Animated.View entering={FadeInDown.duration(300)}>
        <Text style={[styles.title, { color: colors.text }]}>Thống kê</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Tiến trình học tập
        </Text>
      </Animated.View>

      {/* Main Stats */}
      <Animated.View entering={FadeInDown.duration(300).delay(100)} style={styles.statsGrid}>
        <StatCard
          icon="book-outline"
          value={String(stats.totalWords)}
          label="Tổng từ vựng"
          color={colors.primary}
        />
        <StatCard
          icon="checkmark-circle-outline"
          value={String(stats.reviewedWords)}
          label="Đã ôn tập"
          color={colors.accent}
        />
        <StatCard
          icon="trophy-outline"
          value={`${stats.accuracy}%`}
          label="Độ chính xác"
          color={colors.secondary}
        />
        <StatCard
          icon="today-outline"
          value={String(stats.todayQuizzes)}
          label="Lần ôn hôm nay"
          color={colors.success}
        />
      </Animated.View>

      {/* HSK Distribution */}
      <Animated.View entering={FadeInDown.duration(300).delay(200)}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Phân bổ theo HSK
        </Text>
        <View style={[styles.hskChart, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {Array.from({ length: 9 }, (_, i) => i + 1).map((level) => {
            const count = stats.hskCounts[level] ?? 0;
            const barH = stats.maxHsk > 0 ? (count / stats.maxHsk) * 100 : 0;
            const c = HSK_COLORS[level];
            return (
              <View key={level} style={styles.barColumn}>
                <Text style={[styles.barCount, { color: colors.text }]}>
                  {count > 0 ? count : ""}
                </Text>
                <View style={styles.barWrapper}>
                  <View
                    style={[
                      styles.bar,
                      { height: `${Math.max(barH, count > 0 ? 8 : 0)}%`, backgroundColor: c },
                    ]}
                  />
                </View>
                <Text style={[styles.barLabel, { color: c }]}>{level}</Text>
              </View>
            );
          })}
        </View>
      </Animated.View>

      {/* Difficult Words */}
      {stats.difficultWords.length > 0 && (
        <Animated.View entering={FadeInDown.duration(300).delay(300)}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Từ cần chú ý
          </Text>
          <View style={[styles.difficultList, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {stats.difficultWords.map((word, i) => {
              const accuracy =
                word.reviewCount > 0
                  ? Math.round((word.correctCount / word.reviewCount) * 100)
                  : 0;
              return (
                <View
                  key={word.id}
                  style={[
                    styles.difficultRow,
                    i < stats.difficultWords.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.difficultHanzi, { color: colors.text }]}>
                    {word.hanzi}
                  </Text>
                  <Text style={[styles.difficultViet, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {word.vietnamese}
                  </Text>
                  <View
                    style={[
                      styles.accuracyBadge,
                      { backgroundColor: accuracy < 60 ? `${colors.destructive}22` : `${colors.warning}22` },
                    ]}
                  >
                    <Text
                      style={[
                        styles.accuracyText,
                        { color: accuracy < 60 ? colors.destructive : colors.warning },
                      ]}
                    >
                      {accuracy}%
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </Animated.View>
      )}

      {words.length === 0 && (
        <Animated.View entering={FadeInDown.duration(300).delay(100)} style={styles.empty}>
          <Ionicons name="bar-chart-outline" size={56} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Chưa có dữ liệu</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Quét ảnh và luyện tập để xem thống kê
          </Text>
        </Animated.View>
      )}

      <View style={{ height: Platform.OS === "web" ? 34 : 100 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  title: { fontSize: 32, fontWeight: "700" },
  subtitle: { fontSize: 14, fontWeight: "500", marginBottom: 24 },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 28,
  },
  statCard: {
    width: "47%",
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  statIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: { fontSize: 28, fontWeight: "800" },
  statLabel: { fontSize: 13, fontWeight: "500" },
  sectionTitle: { fontSize: 18, fontWeight: "700", marginBottom: 12 },
  hskChart: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: 160,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 4,
    marginBottom: 28,
  },
  barColumn: {
    flex: 1,
    alignItems: "center",
    height: "100%",
    gap: 4,
  },
  barCount: { fontSize: 10, fontWeight: "700" },
  barWrapper: {
    flex: 1,
    width: "100%",
    justifyContent: "flex-end",
  },
  bar: { width: "100%", borderRadius: 4, minHeight: 4 },
  barLabel: { fontSize: 10, fontWeight: "700" },
  difficultList: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 28,
  },
  difficultRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 10,
  },
  difficultHanzi: { fontSize: 22, fontWeight: "700", width: 44 },
  difficultViet: { flex: 1, fontSize: 14, fontWeight: "500" },
  accuracyBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  accuracyText: { fontSize: 13, fontWeight: "700" },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingTop: 60,
  },
  emptyTitle: { fontSize: 20, fontWeight: "700" },
  emptyText: { fontSize: 15, textAlign: "center" },
  success: {},
  warning: {},
});
