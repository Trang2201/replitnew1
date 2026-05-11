import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInRight,
  SlideOutLeft,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { useVocabulary } from "@/context/VocabularyContext";

type QuizMode = "meaning" | "hanzi" | "pinyin";

function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5);
}

export default function QuizSessionScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { wordIds, mode } = useLocalSearchParams<{ wordIds: string; mode: string }>();
  const { words, updateWordStats, recordQuiz } = useVocabulary();

  const quizMode = (mode as QuizMode) ?? "meaning";

  const sessionWords = useMemo(() => {
    const ids = (wordIds ?? "").split(",").filter(Boolean);
    const found = ids.map((id) => words.find((w) => w.id === id)).filter(Boolean) as typeof words;
    return shuffle(found);
  }, [wordIds, words]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, incorrect: 0 });
  const [wrongWords, setWrongWords] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  const currentWord = sessionWords[currentIndex];
  const progress = sessionWords.length > 0 ? (currentIndex / sessionWords.length) : 0;

  const cardScale = useSharedValue(1);
  const cardStyle = useAnimatedStyle(() => ({ transform: [{ scale: cardScale.value }] }));

  const getQuestion = useCallback(() => {
    if (!currentWord) return "";
    if (quizMode === "meaning") return currentWord.hanzi;
    if (quizMode === "hanzi") return currentWord.vietnamese;
    return currentWord.hanzi;
  }, [currentWord, quizMode]);

  const getQuestionLabel = () => {
    if (quizMode === "meaning") return "Từ này có nghĩa là gì?";
    if (quizMode === "hanzi") return "Chữ Hán nào có nghĩa này?";
    return "Đọc pinyin của từ này?";
  };

  const getAnswer = useCallback((word: typeof currentWord) => {
    if (!word) return "";
    if (quizMode === "meaning") return word.vietnamese;
    if (quizMode === "hanzi") return word.hanzi;
    return word.pinyin;
  }, [quizMode]);

  const options = useMemo(() => {
    if (!currentWord) return [];
    const correct = getAnswer(currentWord);
    const distractors = shuffle(
      sessionWords.filter((w) => w.id !== currentWord.id)
    )
      .slice(0, 3)
      .map(getAnswer);
    return shuffle([correct, ...distractors]);
  }, [currentIndex, sessionWords, currentWord, getAnswer]);

  const handleAnswer = async (option: string) => {
    if (selected !== null) return;
    setSelected(option);

    const correct = getAnswer(currentWord);
    const isCorrect = option === correct;

    if (isCorrect) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cardScale.value = withSequence(withSpring(1.03), withSpring(1));
      setScore((s) => ({ ...s, correct: s.correct + 1 }));
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      cardScale.value = withSequence(
        withTiming(0.97, { duration: 60 }),
        withTiming(1.02, { duration: 60 }),
        withTiming(0.98, { duration: 60 }),
        withSpring(1)
      );
      setScore((s) => ({ ...s, incorrect: s.incorrect + 1 }));
      setWrongWords((w) => [...w, currentWord.id]);
    }

    await updateWordStats(currentWord.id, isCorrect);
    await recordQuiz({
      wordId: currentWord.id,
      correct: isCorrect,
      timestamp: new Date().toISOString(),
      quizType: quizMode,
    });

    // Auto-advance after 1.2s
    setTimeout(() => {
      if (currentIndex + 1 >= sessionWords.length) {
        setDone(true);
      } else {
        setCurrentIndex((i) => i + 1);
        setSelected(null);
      }
    }, 1200);
  };

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : insets.bottom + 16;

  if (done || !currentWord) {
    const accuracy =
      sessionWords.length > 0
        ? Math.round((score.correct / sessionWords.length) * 100)
        : 0;
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topPad, paddingBottom: botPad }]}>
        <Animated.View entering={FadeIn.duration(400)} style={styles.resultContainer}>
          <View style={[styles.resultIcon, { backgroundColor: accuracy >= 70 ? `${colors.success}22` : `${colors.destructive}22` }]}>
            <Ionicons
              name={accuracy >= 70 ? "trophy" : "school-outline"}
              size={48}
              color={accuracy >= 70 ? colors.success : colors.destructive}
            />
          </View>

          <Text style={[styles.resultTitle, { color: colors.text }]}>
            {accuracy >= 80 ? "Xuất sắc!" : accuracy >= 60 ? "Tốt lắm!" : "Cần luyện thêm!"}
          </Text>

          <View style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.resultRow}>
              <View style={styles.resultItem}>
                <Text style={[styles.resultValue, { color: colors.success }]}>{score.correct}</Text>
                <Text style={[styles.resultLabel, { color: colors.mutedForeground }]}>Đúng</Text>
              </View>
              <View style={[styles.resultDivider, { backgroundColor: colors.border }]} />
              <View style={styles.resultItem}>
                <Text style={[styles.resultValue, { color: colors.destructive }]}>{score.incorrect}</Text>
                <Text style={[styles.resultLabel, { color: colors.mutedForeground }]}>Sai</Text>
              </View>
              <View style={[styles.resultDivider, { backgroundColor: colors.border }]} />
              <View style={styles.resultItem}>
                <Text style={[styles.resultValue, { color: colors.primary }]}>{accuracy}%</Text>
                <Text style={[styles.resultLabel, { color: colors.mutedForeground }]}>Chính xác</Text>
              </View>
            </View>
          </View>

          {wrongWords.length > 0 && (
            <Text style={[styles.wrongHint, { color: colors.mutedForeground }]}>
              {wrongWords.length} từ cần ôn lại đã được đánh dấu
            </Text>
          )}

          <View style={styles.resultActions}>
            {wrongWords.length > 0 && (
              <Pressable
                style={[styles.retryBtn, { backgroundColor: colors.secondary }]}
                onPress={() => {
                  setCurrentIndex(0);
                  setSelected(null);
                  setScore({ correct: 0, incorrect: 0 });
                  setWrongWords([]);
                  setDone(false);
                }}
              >
                <Ionicons name="refresh" size={18} color="#FFF" />
                <Text style={styles.retryBtnText}>Ôn lại từ sai</Text>
              </Pressable>
            )}
            <Pressable
              style={[styles.doneBtn, { backgroundColor: colors.primary }]}
              onPress={() => router.back()}
            >
              <Text style={styles.doneBtnText}>Hoàn thành</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    );
  }

  const correct = getAnswer(currentWord);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Progress */}
      <View style={[styles.progressContainer, { paddingTop: topPad + 16 }]}>
        <View style={[styles.progressBar, { backgroundColor: colors.muted }]}>
          <Animated.View
            style={[
              styles.progressFill,
              { backgroundColor: colors.primary, width: `${progress * 100}%` },
            ]}
          />
        </View>
        <Text style={[styles.progressText, { color: colors.mutedForeground }]}>
          {currentIndex + 1} / {sessionWords.length}
        </Text>
      </View>

      {/* Question */}
      <Animated.View
        key={currentIndex}
        entering={SlideInRight.duration(250)}
        exiting={SlideOutLeft.duration(200)}
        style={[cardStyle, styles.questionContainer]}
      >
        <Text style={[styles.questionLabel, { color: colors.mutedForeground }]}>
          {getQuestionLabel()}
        </Text>

        <View style={[styles.questionCard, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.primary }]}>
          <Text style={[styles.questionText, {
            color: colors.text,
            fontSize: quizMode === "hanzi" ? 18 : quizMode === "meaning" ? 64 : 56,
          }]}>
            {getQuestion()}
          </Text>
          {quizMode !== "meaning" && (
            <Text style={[styles.questionSub, { color: colors.mutedForeground }]}>
              {currentWord.pinyin}
            </Text>
          )}
        </View>
      </Animated.View>

      {/* Options */}
      <View style={[styles.optionsContainer, { paddingBottom: botPad }]}>
        {options.map((option, i) => {
          const isSelected = selected === option;
          const isCorrectOption = option === correct;
          let bgColor = colors.card;
          let borderColor = colors.border;
          let textColor = colors.text;

          if (selected !== null) {
            if (isCorrectOption) {
              bgColor = `${colors.success}22`;
              borderColor = colors.success;
              textColor = colors.success;
            } else if (isSelected && !isCorrectOption) {
              bgColor = `${colors.destructive}22`;
              borderColor = colors.destructive;
              textColor = colors.destructive;
            }
          }

          return (
            <Pressable
              key={i}
              style={[styles.option, { backgroundColor: bgColor, borderColor }]}
              onPress={() => handleAnswer(option)}
              disabled={selected !== null}
            >
              <Text style={[styles.optionText, { color: textColor }]} numberOfLines={2}>
                {option}
              </Text>
              {selected !== null && isCorrectOption && (
                <Ionicons name="checkmark-circle" size={22} color={colors.success} />
              )}
              {selected !== null && isSelected && !isCorrectOption && (
                <Ionicons name="close-circle" size={22} color={colors.destructive} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  progressContainer: {
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  progressBar: { flex: 1, height: 6, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 3 },
  progressText: { fontSize: 13, fontWeight: "600", minWidth: 40, textAlign: "right" },
  questionContainer: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: "center",
    gap: 12,
  },
  questionLabel: { fontSize: 15, fontWeight: "600", textAlign: "center" },
  questionCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 180,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 4,
    gap: 8,
  },
  questionText: { fontWeight: "700", textAlign: "center" },
  questionSub: { fontSize: 16, fontWeight: "500", textAlign: "center" },
  optionsContainer: {
    paddingHorizontal: 20,
    gap: 10,
    paddingTop: 16,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  optionText: { fontSize: 16, fontWeight: "600", flex: 1 },
  // Result styles
  resultContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 20,
  },
  resultIcon: {
    width: 100,
    height: 100,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  resultTitle: { fontSize: 28, fontWeight: "800" },
  resultCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    width: "100%",
  },
  resultRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
  },
  resultItem: { alignItems: "center", gap: 4 },
  resultValue: { fontSize: 32, fontWeight: "800" },
  resultLabel: { fontSize: 13, fontWeight: "500" },
  resultDivider: { width: 1, height: 40 },
  wrongHint: { fontSize: 14, textAlign: "center" },
  resultActions: { width: "100%", gap: 10 },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  retryBtnText: { color: "#FFF", fontSize: 16, fontWeight: "700" },
  doneBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  doneBtnText: { color: "#FFF", fontSize: 16, fontWeight: "700" },
});
