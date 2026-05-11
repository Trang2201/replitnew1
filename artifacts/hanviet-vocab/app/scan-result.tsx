import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useColors } from "@/hooks/useColors";
import { useVocabulary } from "@/context/VocabularyContext";
import VocabCard from "@/components/VocabCard";

export default function ScanResultScreen() {
  const colors = useColors();
  const router = useRouter();
  const { sourceId, rawText, translation } = useLocalSearchParams<{
    sourceId: string;
    rawText: string;
    translation: string;
  }>();

  const { getWordsBySource } = useVocabulary();
  const words = getWordsBySource(sourceId ?? "");

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={words}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.duration(300).delay(index * 50)}>
            <VocabCard word={item} />
          </Animated.View>
        )}
        ListHeaderComponent={
          <>
            {/* Translation Card */}
            <View style={[styles.translationCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Văn bản gốc</Text>
              <Text style={[styles.rawText, { color: colors.text }]}>{rawText}</Text>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Bản dịch tiếng Việt</Text>
              <Text style={[styles.translation, { color: colors.text }]}>{translation}</Text>
            </View>

            {/* Word count */}
            <View style={styles.countRow}>
              <Text style={[styles.countText, { color: colors.text }]}>
                {words.length} từ vựng mới
              </Text>
              <View style={[styles.badge, { backgroundColor: `${colors.primary}22` }]}>
                <Ionicons name="sparkles" size={14} color={colors.primary} />
                <Text style={[styles.badgeText, { color: colors.primary }]}>AI phân tích</Text>
              </View>
            </View>
          </>
        }
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Platform.OS === "web" ? 34 : 32 },
        ]}
        scrollEnabled={!!words.length}
        ListFooterComponent={
          words.length > 0 ? (
            <Pressable
              style={[styles.quizBtn, { backgroundColor: colors.primary }]}
              onPress={() =>
                router.push({
                  pathname: "/quiz-session",
                  params: {
                    wordIds: words.map((w) => w.id).join(","),
                    mode: "meaning",
                  },
                })
              }
            >
              <Ionicons name="school" size={20} color="#FFF" />
              <Text style={styles.quizBtnText}>Luyện tập ngay</Text>
            </Pressable>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { paddingHorizontal: 20, paddingTop: 16 },
  translationCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
    gap: 8,
  },
  label: { fontSize: 12, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  rawText: { fontSize: 20, fontWeight: "700", lineHeight: 30 },
  divider: { height: 1, marginVertical: 4 },
  translation: { fontSize: 15, lineHeight: 24 },
  countRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  countText: { fontSize: 18, fontWeight: "700" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeText: { fontSize: 12, fontWeight: "600" },
  quizBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 16,
    marginTop: 12,
  },
  quizBtnText: { color: "#FFF", fontSize: 16, fontWeight: "700" },
});
