import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useColors } from "@/hooks/useColors";

interface Props {
  hanzi: string;
  pinyin: string;
  hskLevel: number;
  size?: "sm" | "md" | "lg";
  animated?: boolean;
}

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

export default function HanziDisplay({
  hanzi,
  pinyin,
  hskLevel,
  size = "md",
  animated = false,
}: Props) {
  const colors = useColors();
  const scale = useSharedValue(1);
  const hskColor = HSK_COLORS[hskLevel] ?? "#9333EA";

  React.useEffect(() => {
    if (animated) {
      scale.value = withRepeat(
        withSequence(
          withTiming(1.05, { duration: 800 }),
          withTiming(1, { duration: 800 })
        ),
        -1,
        true
      );
    }
  }, [animated]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const charSize = size === "lg" ? 80 : size === "md" ? 56 : 36;
  const pinyinSize = size === "lg" ? 16 : size === "md" ? 13 : 11;
  const containerSize = size === "lg" ? 130 : size === "md" ? 100 : 70;
  const borderRadius = size === "lg" ? 24 : size === "md" ? 18 : 12;

  return (
    <Animated.View style={[animStyle]}>
      <View
        style={[
          styles.container,
          {
            width: containerSize,
            height: containerSize,
            borderRadius,
            backgroundColor: colors.card,
            borderColor: `${hskColor}33`,
            shadowColor: hskColor,
          },
        ]}
      >
        <Text style={[styles.hanzi, { fontSize: charSize, color: colors.text }]}>
          {hanzi}
        </Text>
        <Text
          style={[
            styles.pinyin,
            { fontSize: pinyinSize, color: colors.mutedForeground },
          ]}
        >
          {pinyin}
        </Text>
        <View style={[styles.hskBadge, { backgroundColor: hskColor }]}>
          <Text style={styles.hskText}>H{hskLevel}</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
    position: "relative",
  },
  hanzi: {
    fontWeight: "700",
    lineHeight: undefined,
    includeFontPadding: false,
  },
  pinyin: {
    fontWeight: "500",
    marginTop: 2,
  },
  hskBadge: {
    position: "absolute",
    top: -6,
    right: -6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  hskText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
});
