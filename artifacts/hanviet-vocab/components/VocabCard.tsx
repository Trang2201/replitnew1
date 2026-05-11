import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useColors } from "@/hooks/useColors";
import { StoredWord } from "@/context/VocabularyContext";

const HSK_COLORS: Record<number, string> = {
  1: "#22C55E",
  2: "#84CC16",
  3: "#EAB308",
  4: "#F97316",
  5: "#EF4444",
  6: "#DC2626",
  7: "#9333EA",
  8: "#7C3AED",
  9: "#1D4ED8",
};

interface Props {
  word: StoredWord;
  compact?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function VocabCard({ word, compact = false }: Props) {
  const colors = useColors();
  const router = useRouter();
  const scale = useSharedValue(1);
  const hskColor = HSK_COLORS[word.hskLevel] ?? "#9333EA";

  const accuracy =
    word.reviewCount > 0
      ? Math.round((word.correctCount / word.reviewCount) * 100)
      : null;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    router.push({
      pathname: "/word-detail",
      params: { wordId: word.id },
    });
  };

  if (compact) {
    return (
      <AnimatedPressable
        style={[animStyle]}
        onPressIn={() => { scale.value = withSpring(0.96); }}
        onPressOut={() => { scale.value = withSpring(1); }}
        onPress={handlePress}
      >
        <View
          style={[
            styles.compactCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={[styles.hskDot, { backgroundColor: hskColor }]} />
          <Text style={[styles.compactHanzi, { color: colors.text }]}>
            {word.hanzi}
          </Text>
          <Text
            style={[styles.compactPinyin, { color: colors.mutedForeground }]}
          >
            {word.pinyin}
          </Text>
          <Text
            style={[styles.compactViet, { color: colors.text }]}
            numberOfLines={1}
          >
            {word.vietnamese}
          </Text>
          {accuracy !== null && (
            <Text
              style={[
                styles.compactAccuracy,
                { color: accuracy >= 70 ? colors.success : colors.destructive },
              ]}
            >
              {accuracy}%
            </Text>
          )}
        </View>
      </AnimatedPressable>
    );
  }

  return (
    <AnimatedPressable
      style={[animStyle]}
      onPressIn={() => { scale.value = withSpring(0.97); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={handlePress}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            shadowColor: colors.primary,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.headerLeft}>
            <Text style={[styles.hanzi, { color: colors.text }]}>
              {word.hanzi}
            </Text>
            <Text style={[styles.pinyin, { color: colors.mutedForeground }]}>
              {word.pinyin}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <View style={[styles.hskBadge, { backgroundColor: `${hskColor}22`, borderColor: hskColor }]}>
              <Text style={[styles.hskText, { color: hskColor }]}>
                HSK {word.hskLevel}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
          </View>
        </View>

        <View
          style={[styles.divider, { backgroundColor: colors.border }]}
        />

        <View style={styles.cardBody}>
          <Text style={[styles.pos, { color: colors.accent }]}>
            {word.partOfSpeech}
          </Text>
          <Text style={[styles.vietnamese, { color: colors.text }]}>
            {word.vietnamese}
          </Text>
        </View>

        {word.reviewCount > 0 && (
          <View style={styles.statsRow}>
            <Ionicons name="checkmark-circle" size={14} color={colors.success} />
            <Text style={[styles.statText, { color: colors.mutedForeground }]}>
              {word.correctCount}/{word.reviewCount}
            </Text>
            {accuracy !== null && (
              <View
                style={[
                  styles.accuracyBadge,
                  {
                    backgroundColor:
                      accuracy >= 70 ? `${colors.success}22` : `${colors.destructive}22`,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.accuracyText,
                    {
                      color: accuracy >= 70 ? colors.success : colors.destructive,
                    },
                  ]}
                >
                  {accuracy}%
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 10,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  hanzi: {
    fontSize: 32,
    fontWeight: "700",
    lineHeight: 40,
  },
  pinyin: {
    fontSize: 14,
    fontWeight: "500",
    marginTop: 2,
  },
  hskBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  hskText: {
    fontSize: 11,
    fontWeight: "700",
  },
  divider: {
    height: 1,
    marginVertical: 10,
  },
  cardBody: {
    gap: 4,
  },
  pos: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  vietnamese: {
    fontSize: 16,
    fontWeight: "500",
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
  },
  statText: {
    fontSize: 12,
    fontWeight: "500",
  },
  accuracyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  accuracyText: {
    fontSize: 12,
    fontWeight: "700",
  },
  // Compact styles
  compactCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 6,
  },
  hskDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  compactHanzi: {
    fontSize: 20,
    fontWeight: "700",
    width: 36,
  },
  compactPinyin: {
    fontSize: 12,
    width: 70,
  },
  compactViet: {
    fontSize: 14,
    fontWeight: "500",
    flex: 1,
  },
  compactAccuracy: {
    fontSize: 12,
    fontWeight: "700",
  },
  success: {},
});
