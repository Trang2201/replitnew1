import { Ionicons } from "@expo/vector-icons";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeInRight, FadeInLeft } from "react-native-reanimated";
import {
  useChatWithAI,
  useTextToSpeechTTS,
  useAnalyzeText,
} from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { useVocabulary, VocabWord } from "@/context/VocabularyContext";

type PersonaId =
  | "friend_f" | "friend_m"
  | "teacher_f" | "teacher_m"
  | "colleague_f" | "boss_m"
  | "girlfriend" | "boyfriend";
type ModeId = "formal" | "casual" | "slang";

interface Persona {
  id: PersonaId;
  emoji: string;
  name: string;
  title: string;
  desc: string;
  voice: string;
}

interface Mode {
  id: ModeId;
  icon: string;
  label: string;
  desc: string;
}

const PERSONAS: Persona[] = [
  { id: "friend_f",   emoji: "👩",     name: "Linh",             title: "Bạn nữ",         desc: "Thân thiện, vui vẻ",      voice: "nova"    },
  { id: "friend_m",   emoji: "👦",     name: "Hào",              title: "Bạn nam",         desc: "Hài hước, thoải mái",     voice: "echo"    },
  { id: "teacher_f",  emoji: "👩‍🏫", name: "Cô Trần",          title: "Giáo viên nữ",    desc: "Kiên nhẫn, cẩn thận",     voice: "shimmer" },
  { id: "teacher_m",  emoji: "👨‍🏫", name: "Thầy Vương",       title: "Giáo viên nam",   desc: "Nghiêm túc, học thuật",   voice: "fable"   },
  { id: "colleague_f",emoji: "👩‍💼", name: "Tiểu Lý",          title: "Đồng nghiệp nữ",  desc: "Lịch sự, chuyên nghiệp",  voice: "nova"    },
  { id: "boss_m",     emoji: "👨‍💼", name: "Giám đốc Trương",  title: "Sếp nam",         desc: "Nghiêm khắc, đòi hỏi",    voice: "onyx"    },
  { id: "girlfriend", emoji: "👩‍❤️‍👨", name: "Tiểu Yến",   title: "Bạn gái",         desc: "Ngọt ngào, hay nũng nịu", voice: "shimmer" },
  { id: "boyfriend",  emoji: "👫",     name: "Tiểu Long",        title: "Bạn trai",        desc: "Lãng mạn, hay trêu đùa",  voice: "echo"    },
];

const MODES: Mode[] = [
  { id: "formal", icon: "📚", label: "Giáo trình", desc: "Tiếng Trung chuẩn mực, đầy đủ ngữ pháp" },
  { id: "casual", icon: "💬", label: "Đời thường",  desc: "Tự nhiên, thông dụng hàng ngày" },
  { id: "slang",  icon: "🔥", label: "Suồng sã",   desc: "Tiếng lóng giới trẻ, ngôn ngữ mạng" },
];

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  pinyin?: string;
  translation?: string;
  correction?: string;
}

function useTTSPlayer(voice: string) {
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const tts = useTextToSpeechTTS();
  const soundRef = useRef<Audio.Sound | null>(null);

  const unload = async () => {
    if (soundRef.current) {
      try { await soundRef.current.unloadAsync(); } catch {}
      soundRef.current = null;
    }
  };

  useEffect(() => () => { unload(); }, []);

  const play = async (text: string) => {
    if (loading || playing) return;
    setLoading(true);
    try {
      await unload();
      const { audioBase64 } = await tts.mutateAsync({ data: { hanzi: text, voice } });
      let uri: string;
      if (Platform.OS === "web") {
        uri = `data:audio/mpeg;base64,${audioBase64}`;
      } else {
        const tmp = FileSystem.cacheDirectory + `tts_chat_${Date.now()}.mp3`;
        await FileSystem.writeAsStringAsync(tmp, audioBase64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        uri = tmp;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true, volume: 1.0 });
      soundRef.current = sound;
      setLoading(false);
      setPlaying(true);
      sound.setOnPlaybackStatusUpdate((s) => {
        if ("didJustFinish" in s && s.didJustFinish) {
          setPlaying(false);
          unload();
        }
      });
    } catch {
      setLoading(false);
      setPlaying(false);
    }
  };

  return { play, loading, playing };
}

function TTSButton({
  text,
  voice,
  colors,
  size = 14,
}: {
  text: string;
  voice: string;
  colors: any;
  size?: number;
}) {
  const { play, loading, playing } = useTTSPlayer(voice);
  return (
    <Pressable
      onPress={() => play(text)}
      style={[styles.ttsBtn, { backgroundColor: `${colors.primary}18` }]}
      hitSlop={8}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Ionicons
          name={playing ? "volume-high" : "volume-medium-outline"}
          size={size}
          color={colors.primary}
        />
      )}
    </Pressable>
  );
}

function WordDetailModal({
  char,
  voice,
  colors,
  onClose,
}: {
  char: string;
  voice: string;
  colors: any;
  onClose: () => void;
}) {
  const lookup = useAnalyzeText();
  const { words, addWordsFromScan, sources } = useVocabulary();
  const [word, setWord] = useState<VocabWord | null>(null);
  const [added, setAdded] = useState(false);

  const alreadyInLib = words.some((w) => w.hanzi === char);

  useEffect(() => {
    setAdded(false);
    setWord(null);
    lookup.mutateAsync({ data: { text: char } }).then((res) => {
      if (res.words && res.words.length > 0) setWord(res.words[0]);
    }).catch(() => {});
  }, [char]);

  const handleAdd = async () => {
    if (!word) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await addWordsFromScan([word], "Hội thoại AI", "custom");
    setAdded(true);
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[styles.modalCard, { backgroundColor: colors.card }]}
          onPress={() => {}}
        >
          {lookup.isPending ? (
            <View style={styles.modalLoading}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.modalLoadingText, { color: colors.mutedForeground }]}>
                Đang tra từ...
              </Text>
            </View>
          ) : !word ? (
            <View style={styles.modalLoading}>
              <Text style={[styles.modalLoadingText, { color: colors.mutedForeground }]}>
                Không tìm thấy thông tin từ này
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.modalHeader}>
                <View style={styles.modalHanziRow}>
                  <Text style={[styles.modalHanzi, { color: colors.text }]}>{word.hanzi}</Text>
                  <TTSButton text={word.hanzi} voice={voice} colors={colors} size={18} />
                </View>
                <Text style={[styles.modalPinyin, { color: colors.primary }]}>{word.pinyin}</Text>
                <Text style={[styles.modalVietnamese, { color: colors.text }]}>{word.vietnamese}</Text>
                <View style={styles.modalBadgeRow}>
                  {word.hskLevel > 0 && (
                    <View style={[styles.hskBadge, { backgroundColor: `${colors.primary}18` }]}>
                      <Text style={[styles.hskBadgeText, { color: colors.primary }]}>
                        HSK {word.hskLevel}
                      </Text>
                    </View>
                  )}
                  {word.partOfSpeech ? (
                    <View style={[styles.posBadge, { backgroundColor: colors.muted }]}>
                      <Text style={[styles.posBadgeText, { color: colors.mutedForeground }]}>
                        {word.partOfSpeech}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {word.examples?.length > 0 && (
                <View style={[styles.examplesBox, { backgroundColor: colors.muted }]}>
                  {word.examples.slice(0, 1).map((ex, i) => (
                    <View key={i} style={styles.exampleItem}>
                      <Text style={[styles.exChinese, { color: colors.text }]}>{ex.chinese}</Text>
                      <Text style={[styles.exPinyin, { color: colors.mutedForeground }]}>{ex.pinyin}</Text>
                      <Text style={[styles.exVietnamese, { color: colors.primary }]}>{ex.vietnamese}</Text>
                    </View>
                  ))}
                </View>
              )}

              <Pressable
                style={[
                  styles.addBtn,
                  {
                    backgroundColor:
                      added || alreadyInLib ? colors.muted : colors.primary,
                  },
                ]}
                onPress={added || alreadyInLib ? undefined : handleAdd}
                disabled={added || alreadyInLib}
              >
                <Ionicons
                  name={added || alreadyInLib ? "checkmark-circle" : "bookmark-outline"}
                  size={18}
                  color={added || alreadyInLib ? colors.mutedForeground : "#FFF"}
                />
                <Text
                  style={[
                    styles.addBtnText,
                    { color: added || alreadyInLib ? colors.mutedForeground : "#FFF" },
                  ]}
                >
                  {alreadyInLib ? "Đã có trong thư viện" : added ? "Đã thêm vào thư viện!" : "Thêm vào thư viện"}
                </Text>
              </Pressable>
            </>
          )}

          <Pressable style={styles.modalCloseBtn} onPress={onClose}>
            <Ionicons name="close" size={20} color={colors.mutedForeground} />
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function TappableChineseText({
  text,
  style,
  colors,
  onPressChar,
}: {
  text: string;
  style: any;
  colors: any;
  onPressChar: (char: string) => void;
}) {
  const chars = [...text];
  const isChinese = (c: string) => /[\u4e00-\u9fff\u3400-\u4dbf]/.test(c);

  return (
    <Text style={style}>
      {chars.map((char, i) =>
        isChinese(char) ? (
          <Text
            key={i}
            onPress={() => {
              Haptics.selectionAsync();
              onPressChar(char);
            }}
            style={[style, styles.tappableChar, { borderBottomColor: `${colors.primary}50` }]}
          >
            {char}
          </Text>
        ) : (
          <Text key={i} style={style}>{char}</Text>
        )
      )}
    </Text>
  );
}

function AIMessage({
  msg,
  colors,
  voice,
  onPressChar,
}: {
  msg: Message;
  colors: any;
  voice: string;
  onPressChar: (char: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Animated.View entering={FadeInLeft.duration(300)} style={styles.aiMsgWrap}>
      <View style={[styles.aiMsgBubble, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.aiMsgTop}>
          <TappableChineseText
            text={msg.content}
            style={[styles.aiMsgChinese, { color: colors.text }]}
            colors={colors}
            onPressChar={onPressChar}
          />
          <TTSButton text={msg.content} voice={voice} colors={colors} />
        </View>
        <Pressable onPress={() => setExpanded((e) => !e)} style={styles.translateToggle}>
          <Text style={[styles.pinyinText, { color: colors.mutedForeground }]} numberOfLines={expanded ? 0 : 1}>
            {msg.pinyin}
          </Text>
          <Ionicons
            name={expanded ? "chevron-up" : "chevron-down"}
            size={13}
            color={colors.mutedForeground}
          />
        </Pressable>
        {expanded && (
          <Text style={[styles.translationText, { color: colors.primary }]}>{msg.translation}</Text>
        )}
      </View>
    </Animated.View>
  );
}

function UserMessage({ msg, colors }: { msg: Message; colors: any }) {
  return (
    <Animated.View entering={FadeInRight.duration(300)} style={styles.userMsgWrap}>
      <View style={[styles.userMsgBubble, { backgroundColor: colors.primary }]}>
        <Text style={styles.userMsgText}>{msg.content}</Text>
      </View>
      {msg.correction ? (
        <View
          style={[styles.correctionBox, { backgroundColor: "#FEF3C715", borderColor: "#F59E0B40" }]}
        >
          <Ionicons name="create-outline" size={12} color="#F59E0B" />
          <Text style={[styles.correctionText, { color: "#B45309" }]}>{msg.correction}</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

export default function ChatScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  const [selectedPersona, setSelectedPersona] = useState<PersonaId | null>(null);
  const [selectedMode, setSelectedMode] = useState<ModeId>("casual");
  const [started, setStarted] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [selectedChar, setSelectedChar] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const chatMutation = useChatWithAI();
  const persona = PERSONAS.find((p) => p.id === selectedPersona);

  const startChat = () => {
    if (!selectedPersona) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setMessages([]);
    setStarted(true);
    kickOffFirstMessage();
  };

  const kickOffFirstMessage = async () => {
    if (!selectedPersona) return;
    const greeting: Message = { id: Date.now().toString(), role: "user", content: "你好！" };
    try {
      const res = await chatMutation.mutateAsync({
        data: {
          messages: [{ role: "user", content: "你好！" }],
          persona: selectedPersona,
          mode: selectedMode,
        },
      });
      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: res.reply,
        pinyin: res.pinyin,
        translation: res.translation,
      };
      setMessages([aiMsg]);
    } catch {
      setMessages([
        {
          id: Date.now().toString(),
          role: "assistant",
          content: "（Lỗi kết nối. Thử lại nhé！）",
          pinyin: "",
          translation: "",
        },
      ]);
    }
  };

  const sendMessage = async (text: string) => {
    if (!text.trim() || !selectedPersona || chatMutation.isPending) return;
    setInput("");
    const userMsg: Message = { id: Date.now().toString(), role: "user", content: text.trim() };
    const draft = [...messages, userMsg];
    setMessages(draft);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const res = await chatMutation.mutateAsync({
        data: {
          messages: draft.map((m) => ({ role: m.role, content: m.content })),
          persona: selectedPersona,
          mode: selectedMode,
        },
      });
      const withCorrection: Message = { ...userMsg, correction: res.correction || undefined };
      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: res.reply,
        pinyin: res.pinyin,
        translation: res.translation,
      };
      setMessages([...messages, withCorrection, aiMsg]);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      setMessages([
        ...draft,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: "（Lỗi kết nối. Thử lại nhé！）",
          pinyin: "",
          translation: "",
        },
      ]);
    }
  };

  const resetChat = () => {
    setStarted(false);
    setMessages([]);
    setSelectedPersona(null);
    setInput("");
  };

  if (!started) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <ScrollView
          contentContainerStyle={[styles.setupContent, { paddingBottom: tabBarHeight + 16 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View entering={FadeInDown.duration(400)}>
            <Text style={[styles.setupTitle, { color: colors.text }]}>Hội thoại AI</Text>
            <Text style={[styles.setupSubtitle, { color: colors.mutedForeground }]}>
              Chọn đối tác trò chuyện và chế độ để luyện tiếng Trung
            </Text>
          </Animated.View>

          <Animated.View entering={FadeInDown.duration(400).delay(80)}>
            <Text style={[styles.sectionLabel, { color: colors.text }]}>Chọn nhân vật</Text>
            <View style={styles.personaGrid}>
              {PERSONAS.map((p) => (
                <Pressable
                  key={p.id}
                  style={[
                    styles.personaCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: selectedPersona === p.id ? colors.primary : colors.border,
                      borderWidth: selectedPersona === p.id ? 2 : 1,
                    },
                  ]}
                  onPress={() => {
                    setSelectedPersona(p.id);
                    Haptics.selectionAsync();
                  }}
                >
                  <Text style={styles.personaEmoji}>{p.emoji}</Text>
                  <Text style={[styles.personaName, { color: colors.text }]}>{p.name}</Text>
                  <Text style={[styles.personaTitle, { color: colors.primary }]}>{p.title}</Text>
                  <Text style={[styles.personaDesc, { color: colors.mutedForeground }]}>{p.desc}</Text>
                  {selectedPersona === p.id && (
                    <View style={[styles.selectedDot, { backgroundColor: colors.primary }]} />
                  )}
                </Pressable>
              ))}
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.duration(400).delay(160)}>
            <Text style={[styles.sectionLabel, { color: colors.text }]}>Chế độ trò chuyện</Text>
            <View style={styles.modeList}>
              {MODES.map((m) => (
                <Pressable
                  key={m.id}
                  style={[
                    styles.modeCard,
                    {
                      backgroundColor: selectedMode === m.id ? `${colors.primary}15` : colors.card,
                      borderColor: selectedMode === m.id ? colors.primary : colors.border,
                      borderWidth: selectedMode === m.id ? 2 : 1,
                    },
                  ]}
                  onPress={() => {
                    setSelectedMode(m.id);
                    Haptics.selectionAsync();
                  }}
                >
                  <Text style={styles.modeIcon}>{m.icon}</Text>
                  <View style={styles.modeInfo}>
                    <Text style={[styles.modeLabel, { color: colors.text }]}>{m.label}</Text>
                    <Text style={[styles.modeDesc, { color: colors.mutedForeground }]}>{m.desc}</Text>
                  </View>
                  {selectedMode === m.id && (
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  )}
                </Pressable>
              ))}
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.duration(400).delay(240)}>
            <Pressable
              style={[
                styles.startBtn,
                { backgroundColor: selectedPersona ? colors.primary : colors.muted },
              ]}
              onPress={startChat}
              disabled={!selectedPersona}
            >
              <Ionicons
                name="chatbubbles"
                size={20}
                color={selectedPersona ? "#FFF" : colors.mutedForeground}
              />
              <Text
                style={[
                  styles.startBtnText,
                  { color: selectedPersona ? "#FFF" : colors.mutedForeground },
                ]}
              >
                {selectedPersona
                  ? `Bắt đầu với ${persona?.name}`
                  : "Chọn nhân vật trước"}
              </Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={["top", "left", "right"]}
    >
      {/* Header */}
      <View style={[styles.chatHeader, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <Pressable onPress={resetChat} style={styles.backBtn} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={colors.primary} />
        </Pressable>
        <View style={styles.chatHeaderInfo}>
          <Text style={styles.chatHeaderEmoji}>{persona?.emoji}</Text>
          <View>
            <Text style={[styles.chatHeaderName, { color: colors.text }]}>{persona?.name}</Text>
            <Text style={[styles.chatHeaderMode, { color: colors.mutedForeground }]}>
              {MODES.find((m) => m.id === selectedMode)?.icon}{" "}
              {MODES.find((m) => m.id === selectedMode)?.label}
            </Text>
          </View>
        </View>
        {chatMutation.isPending && (
          <ActivityIndicator size="small" color={colors.primary} style={{ marginLeft: "auto" }} />
        )}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={tabBarHeight}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.messagesList}
          contentContainerStyle={styles.messagesContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {messages.length === 0 && chatMutation.isPending && (
            <View style={styles.emptyChat}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.emptyChatText, { color: colors.mutedForeground }]}>
                Đang kết nối với {persona?.name}...
              </Text>
            </View>
          )}
          {messages.map((msg) =>
            msg.role === "assistant" ? (
              <AIMessage
                key={msg.id}
                msg={msg}
                colors={colors}
                voice={persona?.voice ?? "alloy"}
                onPressChar={(char) => setSelectedChar(char)}
              />
            ) : (
              <UserMessage key={msg.id} msg={msg} colors={colors} />
            )
          )}
          {chatMutation.isPending && messages.length > 0 && (
            <View style={styles.typingIndicator}>
              <View style={[styles.typingBubble, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.typingText, { color: colors.mutedForeground }]}>
                  {persona?.name} đang trả lời...
                </Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Input row — sits directly above the tab bar */}
        <View
          style={[
            styles.inputRow,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
              paddingBottom: tabBarHeight + (Platform.OS === "ios" ? 0 : insets.bottom),
            },
          ]}
        >
          <TextInput
            style={[styles.input, { color: colors.text, backgroundColor: colors.muted }]}
            placeholder="Nhập tiếng Trung hoặc tiếng Việt..."
            placeholderTextColor={colors.mutedForeground}
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={300}
          />
          <Pressable
            style={[
              styles.sendBtn,
              { backgroundColor: input.trim() && !chatMutation.isPending ? colors.primary : colors.muted },
            ]}
            onPress={() => sendMessage(input)}
            disabled={!input.trim() || chatMutation.isPending}
          >
            <Ionicons
              name="send"
              size={18}
              color={input.trim() && !chatMutation.isPending ? "#FFF" : colors.mutedForeground}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* Word detail modal */}
      {selectedChar && (
        <WordDetailModal
          char={selectedChar}
          voice={persona?.voice ?? "alloy"}
          colors={colors}
          onClose={() => setSelectedChar(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  setupContent: { padding: 20, gap: 24 },
  setupTitle: { fontSize: 28, fontWeight: "800", marginBottom: 6 },
  setupSubtitle: { fontSize: 15, lineHeight: 22 },
  sectionLabel: { fontSize: 17, fontWeight: "700", marginBottom: 12 },
  personaGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  personaCard: {
    width: "47%",
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
    gap: 4,
    position: "relative",
  },
  personaEmoji: { fontSize: 32, marginBottom: 4 },
  personaName: { fontSize: 15, fontWeight: "700" },
  personaTitle: { fontSize: 12, fontWeight: "600" },
  personaDesc: { fontSize: 11, textAlign: "center" },
  selectedDot: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  modeList: { gap: 10 },
  modeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    padding: 14,
  },
  modeIcon: { fontSize: 24 },
  modeInfo: { flex: 1 },
  modeLabel: { fontSize: 15, fontWeight: "700" },
  modeDesc: { fontSize: 12, marginTop: 2 },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 16,
  },
  startBtnText: { fontSize: 16, fontWeight: "700" },

  chatHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { padding: 4 },
  chatHeaderInfo: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  chatHeaderEmoji: { fontSize: 28 },
  chatHeaderName: { fontSize: 16, fontWeight: "700" },
  chatHeaderMode: { fontSize: 12, marginTop: 1 },

  messagesList: { flex: 1 },
  messagesContent: { padding: 16, gap: 12, paddingBottom: 8 },
  emptyChat: { alignItems: "center", paddingVertical: 40, gap: 12 },
  emptyChatText: { fontSize: 14 },

  aiMsgWrap: { alignSelf: "flex-start", maxWidth: "85%" },
  aiMsgBubble: {
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  aiMsgTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  aiMsgChinese: { fontSize: 18, fontWeight: "700", flex: 1, lineHeight: 28 },
  tappableChar: { borderBottomWidth: 1.5 },
  ttsBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 2,
  },
  translateToggle: { flexDirection: "row", alignItems: "center", gap: 4 },
  pinyinText: { fontSize: 13, flex: 1, fontStyle: "italic" },
  translationText: { fontSize: 13, fontWeight: "500", lineHeight: 20 },

  userMsgWrap: { alignSelf: "flex-end", maxWidth: "80%", gap: 4 },
  userMsgBubble: {
    borderRadius: 18,
    borderBottomRightRadius: 4,
    padding: 12,
    paddingHorizontal: 16,
  },
  userMsgText: { color: "#FFF", fontSize: 16, lineHeight: 22 },
  correctionBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
  },
  correctionText: { fontSize: 12, flex: 1, lineHeight: 18 },

  typingIndicator: { alignSelf: "flex-start" },
  typingBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  typingText: { fontSize: 13 },

  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingTop: 10,
    paddingHorizontal: 12,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 100,
    minHeight: 42,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 24,
    padding: 24,
    gap: 16,
    position: "relative",
  },
  modalLoading: { alignItems: "center", paddingVertical: 24, gap: 12 },
  modalLoadingText: { fontSize: 14 },
  modalHeader: { gap: 6 },
  modalHanziRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  modalHanzi: { fontSize: 48, fontWeight: "800" },
  modalPinyin: { fontSize: 18, fontStyle: "italic", fontWeight: "500" },
  modalVietnamese: { fontSize: 20, fontWeight: "700" },
  modalBadgeRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  hskBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  hskBadgeText: { fontSize: 12, fontWeight: "700" },
  posBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  posBadgeText: { fontSize: 12 },
  examplesBox: { borderRadius: 14, padding: 14 },
  exampleItem: { gap: 3 },
  exChinese: { fontSize: 15, fontWeight: "600" },
  exPinyin: { fontSize: 12, fontStyle: "italic" },
  exVietnamese: { fontSize: 13, fontWeight: "500" },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  addBtnText: { fontSize: 15, fontWeight: "700" },
  modalCloseBtn: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
