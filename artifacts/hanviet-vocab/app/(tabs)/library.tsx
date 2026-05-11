import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { useVocabulary } from "@/context/VocabularyContext";
import VocabCard from "@/components/VocabCard";

type FilterType = "all" | "hsk" | "source";
type SortType = "date" | "hsk" | "accuracy";

const HSK_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const HSK_COLORS: Record<number, string> = {
  1: "#22C55E", 2: "#84CC16", 3: "#EAB308", 4: "#F97316",
  5: "#EF4444", 6: "#DC2626", 7: "#9333EA", 8: "#7C3AED", 9: "#1D4ED8",
};

export default function LibraryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { words, sources } = useVocabulary();

  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<FilterType>("all");
  const [selectedHsk, setSelectedHsk] = useState<number | null>(null);
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [sort, setSort] = useState<SortType>("date");

  const filtered = useMemo(() => {
    let result = words;

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (w) =>
          w.hanzi.includes(q) ||
          w.vietnamese.toLowerCase().includes(q) ||
          w.pinyin.toLowerCase().includes(q)
      );
    }

    if (filterType === "hsk" && selectedHsk) {
      result = result.filter((w) => w.hskLevel === selectedHsk);
    } else if (filterType === "source" && selectedSource) {
      result = result.filter((w) => w.sourceId === selectedSource);
    }

    return [...result].sort((a, b) => {
      if (sort === "date") return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
      if (sort === "hsk") return a.hskLevel - b.hskLevel;
      if (sort === "accuracy") {
        const accA = a.reviewCount > 0 ? a.correctCount / a.reviewCount : -1;
        const accB = b.reviewCount > 0 ? b.correctCount / b.reviewCount : -1;
        return accA - accB;
      }
      return 0;
    });
  }, [words, search, filterType, selectedHsk, selectedSource, sort]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16 }]}>
        <Animated.View entering={FadeInDown.duration(300)}>
          <Text style={[styles.title, { color: colors.text }]}>Thư viện</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            {words.length} từ vựng
          </Text>
        </Animated.View>

        {/* Search */}
        <View style={[styles.searchRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Tìm từ vựng..."
            placeholderTextColor={colors.mutedForeground}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")}>
              <Ionicons name="close-circle" size={18} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>

        {/* Filter Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
          {(["all", "hsk", "source"] as FilterType[]).map((f) => {
            const labels = { all: "Tất cả", hsk: "Theo HSK", source: "Theo nguồn" };
            const active = filterType === f;
            return (
              <Pressable
                key={f}
                style={[
                  styles.filterBtn,
                  { backgroundColor: active ? colors.primary : colors.muted },
                ]}
                onPress={() => setFilterType(f)}
              >
                <Text style={[styles.filterBtnText, { color: active ? "#FFF" : colors.mutedForeground }]}>
                  {labels[f]}
                </Text>
              </Pressable>
            );
          })}

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          {(["date", "hsk", "accuracy"] as SortType[]).map((s) => {
            const labels = { date: "Mới nhất", hsk: "HSK", accuracy: "Độ chính xác" };
            const active = sort === s;
            return (
              <Pressable
                key={s}
                style={[
                  styles.filterBtn,
                  { backgroundColor: active ? `${colors.accent}22` : "transparent", borderColor: active ? colors.accent : colors.border, borderWidth: 1 },
                ]}
                onPress={() => setSort(s)}
              >
                <Text style={[styles.filterBtnText, { color: active ? colors.accent : colors.mutedForeground }]}>
                  {labels[s]}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* HSK filter chips */}
        {filterType === "hsk" && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.hskScroll}>
            {HSK_LEVELS.map((level) => {
              const count = words.filter((w) => w.hskLevel === level).length;
              if (count === 0) return null;
              const active = selectedHsk === level;
              const c = HSK_COLORS[level];
              return (
                <Pressable
                  key={level}
                  style={[
                    styles.hskChip,
                    { backgroundColor: active ? c : `${c}22`, borderColor: c },
                  ]}
                  onPress={() => setSelectedHsk(active ? null : level)}
                >
                  <Text style={[styles.hskChipText, { color: active ? "#FFF" : c }]}>
                    HSK{level} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* Source filter chips */}
        {filterType === "source" && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.hskScroll}>
            {sources.map((src) => {
              const active = selectedSource === src.id;
              return (
                <Pressable
                  key={src.id}
                  style={[
                    styles.sourceChip,
                    { backgroundColor: active ? colors.primary : colors.muted, borderColor: colors.border },
                  ]}
                  onPress={() => setSelectedSource(active ? null : src.id)}
                >
                  <Text style={[styles.hskChipText, { color: active ? "#FFF" : colors.mutedForeground }]}>
                    {src.name} ({src.wordCount})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* Word List */}
      {words.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="library-outline" size={56} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Chưa có từ vựng</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Quét ảnh để thêm từ vựng mới
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <VocabCard word={item} />}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: Platform.OS === "web" ? 34 : 100 },
          ]}
          scrollEnabled={!!filtered.length}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="search-outline" size={40} color={colors.mutedForeground} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                Không tìm thấy từ vựng
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 12 },
  title: { fontSize: 32, fontWeight: "700" },
  subtitle: { fontSize: 14, fontWeight: "500", marginBottom: 16 },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 15 },
  filterScroll: { marginBottom: 8 },
  filterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    marginRight: 8,
  },
  filterBtnText: { fontSize: 13, fontWeight: "600" },
  divider: { width: 1, height: 28, marginRight: 8, alignSelf: "center" },
  hskScroll: { marginBottom: 4 },
  hskChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
  },
  hskChipText: { fontSize: 12, fontWeight: "700" },
  sourceChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
  },
  list: { paddingHorizontal: 20, paddingTop: 8 },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingTop: 80,
  },
  emptyTitle: { fontSize: 20, fontWeight: "700" },
  emptyText: { fontSize: 15, textAlign: "center" },
});
