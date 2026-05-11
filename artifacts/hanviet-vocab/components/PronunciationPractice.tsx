import { Ionicons } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  FadeIn,
  FadeInDown,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useScorePronunciation, useTextToSpeechTTS } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";

type Status = "idle" | "recording" | "processing" | "result" | "error";

interface PronunciationResult {
  score: number;
  grade: string;
  transcribedText: string;
  feedback: string;
  details: string;
}

interface Props {
  hanzi: string;
  pinyin: string;
}

const MAX_SECONDS = 10;

const GRADE_COLORS: Record<string, string> = {
  S: "#F59E0B",
  A: "#22C55E",
  B: "#3B82F6",
  C: "#F97316",
  D: "#EF4444",
};

function ScoreCircle({ score, grade, color }: { score: number; grade: string; color: string }) {
  const animated = useSharedValue(0);

  useEffect(() => {
    animated.value = withTiming(score / 100, { duration: 900 });
  }, [score]);

  const circumference = 2 * Math.PI * 40;
  const dashStyle = useAnimatedStyle(() => ({
    opacity: animated.value > 0 ? 1 : 0,
  }));

  return (
    <View style={styles.scoreCircleWrap}>
      <View style={[styles.scoreCircleBg, { borderColor: `${color}30` }]}>
        <Animated.View style={dashStyle}>
          <Text style={[styles.scoreNumber, { color }]}>{score}</Text>
          <Text style={[styles.scoreLabel, { color }]}>/ 100</Text>
        </Animated.View>
      </View>
      <View style={[styles.gradeBadge, { backgroundColor: color }]}>
        <Text style={styles.gradeText}>{grade}</Text>
      </View>
    </View>
  );
}

export default function PronunciationPractice({ hanzi, pinyin }: Props) {
  const colors = useColors();
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<PronunciationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(MAX_SECONDS);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  const scorePronunciation = useScorePronunciation();
  const tts = useTextToSpeechTTS();

  const micScale = useSharedValue(1);
  const bar1 = useSharedValue(0.3);
  const bar2 = useSharedValue(0.5);
  const bar3 = useSharedValue(0.7);
  const bar4 = useSharedValue(0.4);
  const bar5 = useSharedValue(0.6);

  const micStyle = useAnimatedStyle(() => ({ transform: [{ scale: micScale.value }] }));
  const b1 = useAnimatedStyle(() => ({ height: bar1.value * 40 + 6 }));
  const b2 = useAnimatedStyle(() => ({ height: bar2.value * 40 + 6 }));
  const b3 = useAnimatedStyle(() => ({ height: bar3.value * 40 + 6 }));
  const b4 = useAnimatedStyle(() => ({ height: bar4.value * 40 + 6 }));
  const b5 = useAnimatedStyle(() => ({ height: bar5.value * 40 + 6 }));

  const startWaveAnimation = useCallback(() => {
    const animate = (sv: SharedValue<number>, delay: number) => {
      sv.value = withRepeat(
        withSequence(
          withTiming(Math.random() * 0.6 + 0.4, { duration: 200 + delay }),
          withTiming(Math.random() * 0.3 + 0.1, { duration: 200 + delay })
        ),
        -1,
        true
      );
    };
    animate(bar1, 0);
    animate(bar2, 60);
    animate(bar3, 120);
    animate(bar4, 80);
    animate(bar5, 40);
    micScale.value = withRepeat(withSequence(withSpring(1.12), withSpring(1.0)), -1, true);
  }, []);

  const stopWaveAnimation = useCallback(() => {
    cancelAnimation(bar1);
    cancelAnimation(bar2);
    cancelAnimation(bar3);
    cancelAnimation(bar4);
    cancelAnimation(bar5);
    cancelAnimation(micScale);
    bar1.value = withTiming(0.3, { duration: 200 });
    bar2.value = withTiming(0.5, { duration: 200 });
    bar3.value = withTiming(0.7, { duration: 200 });
    bar4.value = withTiming(0.4, { duration: 200 });
    bar5.value = withTiming(0.6, { duration: 200 });
    micScale.value = withSpring(1);
  }, []);

  const clearTimer = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  };

  const unloadSound = async () => {
    if (soundRef.current) {
      try { await soundRef.current.unloadAsync(); } catch {}
      soundRef.current = null;
    }
  };

  const playTTSSample = async () => {
    if (ttsLoading || ttsPlaying) return;
    setTtsLoading(true);
    try {
      await unloadSound();
      const { audioBase64 } = await tts.mutateAsync({ data: { hanzi } });

      let uri: string;
      if (Platform.OS === "web") {
        uri = `data:audio/mpeg;base64,${audioBase64}`;
      } else {
        const tmpPath = FileSystem.cacheDirectory + `tts_${Date.now()}.mp3`;
        await FileSystem.writeAsStringAsync(tmpPath, audioBase64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        uri = tmpPath;
      }

      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: true, volume: 1.0 }
      );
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
    } catch (err) {
      console.error("[TTS] error:", err);
      setTtsLoading(false);
      setTtsPlaying(false);
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setResult(null);

    try {
      const { status: permStatus } = await Audio.requestPermissionsAsync();
      if (permStatus !== "granted") {
        setErrorMsg("Hãy cho phép ứng dụng sử dụng microphone trong Cài đặt.");
        setStatus("error");
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );

      recordingRef.current = recording;
      setStatus("recording");
      setSecondsLeft(MAX_SECONDS);
      startWaveAnimation();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      let secs = MAX_SECONDS;
      timerRef.current = setInterval(() => {
        secs -= 1;
        setSecondsLeft(secs);
        if (secs <= 0) stopRecordingAndScore();
      }, 1000);
    } catch (err) {
      setErrorMsg("Không thể khởi động microphone. Thử lại.");
      setStatus("error");
    }
  };

  const stopRecordingAndScore = async () => {
    clearTimer();
    stopWaveAnimation();

    const recording = recordingRef.current;
    if (!recording) return;

    try {
      await recording.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
    } catch {
      // already stopped
    }

    const uri = recording.getURI();
    recordingRef.current = null;

    if (!uri) {
      setErrorMsg("Không lấy được file âm thanh. Thử lại.");
      setStatus("error");
      return;
    }

    setStatus("processing");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      let audioBase64 = "";
      let mimeType = "audio/m4a";

      if (Platform.OS === "web") {
        const resp = await fetch(uri);
        const blob = await resp.blob();
        mimeType = blob.type || "audio/webm";
        audioBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const r = reader.result as string;
            resolve(r.split(",")[1] ?? "");
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      } else {
        try {
          audioBase64 = await FileSystem.readAsStringAsync(uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
        } catch (fsErr) {
          setErrorMsg("Không đọc được file âm thanh. Thử ghi âm lại.");
          setStatus("error");
          return;
        }
      }

      if (!audioBase64 || audioBase64.length < 100) {
        setErrorMsg("File âm thanh bị trống hoặc quá ngắn. Thử ghi âm lại.");
        setStatus("error");
        return;
      }

      const res = await scorePronunciation.mutateAsync({
        data: { audioBase64, mimeType, expectedHanzi: hanzi, expectedPinyin: pinyin },
      });

      setResult(res);
      setStatus("result");
      Haptics.notificationAsync(
        res.score >= 70
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[PronunciationPractice] score error:", msg);
      setErrorMsg(`Lỗi: ${msg}`);
      setStatus("error");
    }
  };

  const reset = () => {
    clearTimer();
    stopWaveAnimation();
    if (recordingRef.current) {
      recordingRef.current.stopAndUnloadAsync().catch(() => {});
      recordingRef.current = null;
    }
    setStatus("idle");
    setResult(null);
    setErrorMsg(null);
    setSecondsLeft(MAX_SECONDS);
  };

  useEffect(() => () => { clearTimer(); unloadSound(); }, []);

  const gradeColor = result ? (GRADE_COLORS[result.grade] ?? colors.primary) : colors.primary;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: `${colors.primary}33` }]}>
      <View style={styles.header}>
        <Ionicons name="mic" size={18} color={colors.primary} />
        <Text style={[styles.title, { color: colors.text }]}>Luyện phát âm</Text>
      </View>

      {/* Prompt */}
      <View style={[styles.promptBox, { backgroundColor: colors.muted }]}>
        <Text style={[styles.promptHanzi, { color: colors.text }]}>{hanzi}</Text>
        <Text style={[styles.promptPinyin, { color: colors.mutedForeground }]}>{pinyin}</Text>
        <Text style={[styles.promptHint, { color: colors.mutedForeground }]}>Đọc to câu trên</Text>
        <Pressable
          style={[
            styles.ttsBtn,
            {
              backgroundColor: ttsPlaying
                ? `${colors.primary}20`
                : `${colors.primary}15`,
              borderColor: `${colors.primary}50`,
            },
          ]}
          onPress={playTTSSample}
          disabled={ttsLoading || ttsPlaying}
        >
          {ttsLoading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Ionicons
              name={ttsPlaying ? "volume-high" : "volume-medium-outline"}
              size={16}
              color={colors.primary}
            />
          )}
          <Text style={[styles.ttsBtnText, { color: colors.primary }]}>
            {ttsLoading ? "Đang tạo..." : ttsPlaying ? "Đang phát..." : "Nghe mẫu"}
          </Text>
        </Pressable>
      </View>

      {/* IDLE */}
      {status === "idle" && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.center}>
          <Pressable
            style={[styles.micBtn, { backgroundColor: colors.primary }]}
            onPress={startRecording}
          >
            <Ionicons name="mic" size={32} color="#FFF" />
          </Pressable>
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            Nhấn để bắt đầu ghi âm (tối đa {MAX_SECONDS}s)
          </Text>
        </Animated.View>
      )}

      {/* RECORDING */}
      {status === "recording" && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.recordingWrap}>
          <View style={styles.waveRow}>
            {[b1, b2, b3, b4, b5].map((bStyle, i) => (
              <Animated.View
                key={i}
                style={[styles.waveBar, bStyle, { backgroundColor: colors.primary }]}
              />
            ))}
          </View>
          <Animated.View style={[micStyle]}>
            <Pressable
              style={[styles.micBtnRecording, { backgroundColor: colors.destructive }]}
              onPress={stopRecordingAndScore}
            >
              <Ionicons name="stop" size={28} color="#FFF" />
            </Pressable>
          </Animated.View>
          <Text style={[styles.timerText, { color: colors.destructive }]}>
            {secondsLeft}s
          </Text>
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            Đang ghi âm… Nhấn dừng khi xong
          </Text>
        </Animated.View>
      )}

      {/* PROCESSING */}
      {status === "processing" && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.hint, { color: colors.mutedForeground, marginTop: 12 }]}>
            AI đang phân tích phát âm...
          </Text>
        </Animated.View>
      )}

      {/* RESULT */}
      {status === "result" && result && (
        <Animated.View entering={FadeInDown.duration(400)} style={styles.resultWrap}>
          <ScoreCircle score={result.score} grade={result.grade} color={gradeColor} />

          {result.transcribedText ? (
            <View style={[styles.transcribedBox, { backgroundColor: colors.muted }]}>
              <Text style={[styles.transcribedLabel, { color: colors.mutedForeground }]}>
                AI nghe được:
              </Text>
              <Text style={[styles.transcribedText, { color: colors.text }]}>
                {result.transcribedText}
              </Text>
            </View>
          ) : null}

          <View style={[styles.feedbackBox, { backgroundColor: `${gradeColor}15`, borderColor: `${gradeColor}40` }]}>
            <Text style={[styles.feedbackText, { color: colors.text }]}>{result.feedback}</Text>
            {result.details ? (
              <Text style={[styles.detailsText, { color: colors.mutedForeground }]}>{result.details}</Text>
            ) : null}
          </View>

          <Pressable
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
            onPress={reset}
          >
            <Ionicons name="refresh" size={16} color="#FFF" />
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </Animated.View>
      )}

      {/* ERROR */}
      {status === "error" && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.center}>
          <Ionicons name="alert-circle-outline" size={36} color={colors.destructive} />
          <Text style={[styles.hint, { color: colors.destructive, marginTop: 8 }]}>
            {errorMsg}
          </Text>
          <Pressable style={[styles.retryBtn, { backgroundColor: colors.primary, marginTop: 12 }]} onPress={reset}>
            <Ionicons name="refresh" size={16} color="#FFF" />
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 2,
    padding: 20,
    marginBottom: 24,
    gap: 16,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 18, fontWeight: "700" },
  promptBox: {
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    gap: 4,
  },
  promptHanzi: { fontSize: 36, fontWeight: "800", letterSpacing: 3 },
  promptPinyin: { fontSize: 16, fontWeight: "500" },
  promptHint: { fontSize: 12, marginTop: 4 },
  ttsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  ttsBtnText: { fontSize: 13, fontWeight: "600" },
  center: { alignItems: "center", paddingVertical: 12, gap: 12 },
  micBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  micBtnRecording: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
  recordingWrap: { alignItems: "center", gap: 12 },
  waveRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 50,
  },
  waveBar: {
    width: 5,
    borderRadius: 3,
    minHeight: 6,
  },
  timerText: { fontSize: 22, fontWeight: "800" },
  hint: { fontSize: 13, textAlign: "center", fontWeight: "500", maxWidth: 260 },
  resultWrap: { gap: 14 },
  scoreCircleWrap: { alignItems: "center", position: "relative", paddingBottom: 8 },
  scoreCircleBg: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreNumber: { fontSize: 34, fontWeight: "900", textAlign: "center" },
  scoreLabel: { fontSize: 12, fontWeight: "600", textAlign: "center", marginTop: -4 },
  gradeBadge: {
    position: "absolute",
    bottom: 0,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 12,
  },
  gradeText: { color: "#FFF", fontSize: 15, fontWeight: "900" },
  transcribedBox: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  transcribedLabel: { fontSize: 11, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  transcribedText: { fontSize: 18, fontWeight: "700" },
  feedbackBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  feedbackText: { fontSize: 15, fontWeight: "600", lineHeight: 22 },
  detailsText: { fontSize: 13, lineHeight: 20 },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryBtnText: { color: "#FFF", fontSize: 15, fontWeight: "700" },
});
