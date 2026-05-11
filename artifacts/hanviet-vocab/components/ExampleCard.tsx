import { Ionicons } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useScorePronunciation, useTextToSpeechTTS } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";

interface VocabExample {
  chinese: string;
  pinyin: string;
  vietnamese: string;
}

interface Props {
  example: VocabExample;
  index: number;
}

type RecordStatus = "idle" | "recording" | "processing" | "result" | "error";

const GRADE_COLORS: Record<string, string> = {
  S: "#F59E0B", A: "#22C55E", B: "#3B82F6", C: "#F97316", D: "#EF4444",
};

const MAX_SECONDS = 12;

export default function ExampleCard({ example, index }: Props) {
  const colors = useColors();
  const [recStatus, setRecStatus] = useState<RecordStatus>("idle");
  const [score, setScore] = useState<{ score: number; grade: string; feedback: string; transcribedText: string } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(MAX_SECONDS);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [showPractice, setShowPractice] = useState(false);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  const scoreHook = useScorePronunciation();
  const tts = useTextToSpeechTTS();

  const clearTimer = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  };

  const unloadSound = async () => {
    if (soundRef.current) {
      try { await soundRef.current.unloadAsync(); } catch {}
      soundRef.current = null;
    }
  };

  useEffect(() => () => { clearTimer(); unloadSound(); }, []);

  const playTTS = async () => {
    if (ttsLoading || ttsPlaying) return;
    setTtsLoading(true);
    try {
      await unloadSound();
      const { audioBase64 } = await tts.mutateAsync({ data: { hanzi: example.chinese } });

      let uri: string;
      if (Platform.OS === "web") {
        uri = `data:audio/mpeg;base64,${audioBase64}`;
      } else {
        const tmpPath = FileSystem.cacheDirectory + `tts_ex_${index}_${Date.now()}.mp3`;
        await FileSystem.writeAsStringAsync(tmpPath, audioBase64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        uri = tmpPath;
      }

      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true, volume: 1.0 });
      soundRef.current = sound;
      setTtsLoading(false);
      setTtsPlaying(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      sound.setOnPlaybackStatusUpdate((s) => {
        if ("didJustFinish" in s && s.didJustFinish) {
          setTtsPlaying(false);
          unloadSound();
        }
      });
    } catch {
      setTtsLoading(false);
      setTtsPlaying(false);
    }
  };

  const startRecording = async () => {
    setScore(null);
    try {
      const { status: perm } = await Audio.requestPermissionsAsync();
      if (perm !== "granted") { setRecStatus("error"); return; }

      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recordingRef.current = recording;
      setRecStatus("recording");
      setSecondsLeft(MAX_SECONDS);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      let secs = MAX_SECONDS;
      timerRef.current = setInterval(() => {
        secs -= 1;
        setSecondsLeft(secs);
        if (secs <= 0) stopAndScore();
      }, 1000);
    } catch {
      setRecStatus("error");
    }
  };

  const stopAndScore = async () => {
    clearTimer();
    const recording = recordingRef.current;
    if (!recording) return;

    try {
      await recording.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
    } catch {}

    const uri = recording.getURI();
    recordingRef.current = null;

    if (!uri) { setRecStatus("error"); return; }

    setRecStatus("processing");

    try {
      let audioBase64 = "";
      if (Platform.OS === "web") {
        const resp = await fetch(uri);
        const blob = await resp.blob();
        audioBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string).split(",")[1] ?? "");
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      } else {
        try {
          audioBase64 = await FileSystem.readAsStringAsync(uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
        } catch {
          setRecStatus("error");
          return;
        }
      }

      if (!audioBase64 || audioBase64.length < 100) { setRecStatus("error"); return; }

      const res = await scoreHook.mutateAsync({
        data: {
          audioBase64,
          mimeType: "audio/m4a",
          expectedHanzi: example.chinese,
          expectedPinyin: example.pinyin,
        },
      });

      setScore({ score: res.score, grade: res.grade, feedback: res.feedback, transcribedText: res.transcribedText });
      setRecStatus("result");
      Haptics.notificationAsync(
        res.score >= 70
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[ExampleCard] score error:", msg);
      setRecStatus("error");
    }
  };

  const resetPractice = () => {
    setRecStatus("idle");
    setScore(null);
    setSecondsLeft(MAX_SECONDS);
  };

  const gradeColor = score ? (GRADE_COLORS[score.grade] ?? colors.primary) : colors.primary;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderLeftColor: colors.primary }]}>
      {/* Text content */}
      <Text style={[styles.chinese, { color: colors.text }]}>{example.chinese}</Text>
      <Text style={[styles.pinyin, { color: colors.mutedForeground }]}>{example.pinyin}</Text>
      <Text style={[styles.vietnamese, { color: colors.primary }]}>{example.vietnamese}</Text>

      {/* Action row */}
      <View style={styles.actionRow}>
        {/* TTS button */}
        <Pressable
          style={[styles.actionBtn, { backgroundColor: `${colors.primary}15`, borderColor: `${colors.primary}40` }]}
          onPress={playTTS}
          disabled={ttsLoading || ttsPlaying}
        >
          {ttsLoading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Ionicons
              name={ttsPlaying ? "volume-high" : "volume-medium-outline"}
              size={15}
              color={colors.primary}
            />
          )}
          <Text style={[styles.actionBtnText, { color: colors.primary }]}>
            {ttsPlaying ? "Đang phát" : "Nghe mẫu"}
          </Text>
        </Pressable>

        {/* Practice toggle / record button */}
        {!showPractice ? (
          <Pressable
            style={[styles.actionBtn, { backgroundColor: `${colors.secondary}15`, borderColor: `${colors.secondary}40` }]}
            onPress={() => setShowPractice(true)}
          >
            <Ionicons name="mic-outline" size={15} color={colors.secondary} />
            <Text style={[styles.actionBtnText, { color: colors.secondary }]}>Luyện nói</Text>
          </Pressable>
        ) : (
          <Pressable
            style={[
              styles.actionBtn,
              {
                backgroundColor: recStatus === "recording"
                  ? `${colors.destructive}20`
                  : `${colors.secondary}15`,
                borderColor: recStatus === "recording"
                  ? colors.destructive
                  : `${colors.secondary}40`,
              },
            ]}
            onPress={recStatus === "idle" || recStatus === "result" || recStatus === "error"
              ? startRecording
              : recStatus === "recording"
              ? stopAndScore
              : undefined}
            disabled={recStatus === "processing"}
          >
            {recStatus === "processing" ? (
              <ActivityIndicator size="small" color={colors.secondary} />
            ) : (
              <Ionicons
                name={recStatus === "recording" ? "stop-circle" : "mic"}
                size={15}
                color={recStatus === "recording" ? colors.destructive : colors.secondary}
              />
            )}
            <Text style={[styles.actionBtnText, {
              color: recStatus === "recording" ? colors.destructive : recStatus === "processing" ? colors.secondary : colors.secondary,
            }]}>
              {recStatus === "idle" ? "Bắt đầu"
                : recStatus === "recording" ? `Dừng (${secondsLeft}s)`
                : recStatus === "processing" ? "Đang chấm..."
                : recStatus === "result" ? "Thử lại"
                : "Thử lại"}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Score result */}
      {recStatus === "result" && score && (
        <Animated.View entering={FadeInDown.duration(300)} style={[styles.scoreRow, { backgroundColor: `${gradeColor}12`, borderColor: `${gradeColor}35` }]}>
          <View style={[styles.gradeBadge, { backgroundColor: gradeColor }]}>
            <Text style={styles.gradeText}>{score.grade}</Text>
          </View>
          <View style={styles.scoreInfo}>
            <Text style={[styles.scoreNum, { color: gradeColor }]}>{score.score}/100</Text>
            <Text style={[styles.scoreFeedback, { color: colors.text }]}>{score.feedback}</Text>
            {score.transcribedText ? (
              <Text style={[styles.transcribed, { color: colors.mutedForeground }]}>
                AI nghe: {score.transcribedText}
              </Text>
            ) : null}
          </View>
        </Animated.View>
      )}

      {/* Error */}
      {recStatus === "error" && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.errorRow}>
          <Ionicons name="alert-circle-outline" size={14} color={colors.destructive} />
          <Text style={[styles.errorText, { color: colors.destructive }]}>Lỗi chấm điểm. Thử lại.</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderLeftWidth: 4,
    padding: 14,
    marginBottom: 10,
    gap: 4,
  },
  chinese: { fontSize: 18, fontWeight: "700" },
  pinyin: { fontSize: 13 },
  vietnamese: { fontSize: 14, fontWeight: "600", marginTop: 2 },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    flexWrap: "wrap",
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 13, fontWeight: "600" },
  scoreRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  gradeBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  gradeText: { color: "#FFF", fontSize: 16, fontWeight: "900" },
  scoreInfo: { flex: 1, gap: 2 },
  scoreNum: { fontSize: 15, fontWeight: "800" },
  scoreFeedback: { fontSize: 13, fontWeight: "500", lineHeight: 18 },
  transcribed: { fontSize: 12, marginTop: 2, fontStyle: "italic" },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  errorText: { fontSize: 12, fontWeight: "500" },
});
