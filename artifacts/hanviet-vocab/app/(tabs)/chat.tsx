import { Ionicons } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeInRight, FadeInLeft } from "react-native-reanimated";
import { useChatWithAI, useTextToSpeechTTS } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";

type PersonaId = "friend_f" | "friend_m" | "teacher_f" | "teacher_m" | "colleague_f" | "boss_m" | "girlfriend" | "boyfriend";
type ModeId = "formal" | "casual" | "slang";

interface Persona {
  id: PersonaId;
  emoji: string;
  name: string;
  title: string;
  desc: string;
}

interface Mode {
  id: ModeId;
  icon: string;
  label: string;
  desc: string;
}

const PERSONAS: Persona[] = [
  { id: "friend_f", emoji: "👩", name: "Linh", title: "Bạn nữ", desc: "Thân thiện, vui vẻ" },
  { id: "friend_m", emoji: "👦", name: "Hào", title: "Bạn nam", desc: "Hài hước, thoải mái" },
  { id: "teacher_f", emoji: "👩‍🏫", name: "Cô Trần", title: "Giáo viên nữ", desc: "Kiên nhẫn, cẩn thận" },
  { id: "teacher_m", emoji: "👨‍🏫", name: "Thầy Vương", title: "Giáo viên nam", desc: "Nghiêm túc, học thuật" },
  { id: "colleague_f", emoji: "👩‍💼", name: "Tiểu Lý", title: "Đồng nghiệp nữ", desc: "Lịch sự, chuyên nghiệp" },
  { id: "boss_m", emoji: "👨‍💼", name: "Giám đốc Trương", title: "Sếp nam", desc: "Nghiêm khắc, đòi hỏi" },
  { id: "girlfriend", emoji: "👩‍❤️‍👨", name: "Tiểu Yến", title: "Bạn gái", desc: "Ngọt ngào, hay nũng nịu" },
  { id: "boyfriend", emoji: "👫", name: "Tiểu Long", title: "Bạn trai", desc: "Lãng mạn, hay trêu đùa" },
];

const MODES: Mode[] = [
  { id: "formal", icon: "📚", label: "Giáo trình", desc: "Tiếng Trung chuẩn mực, đầy đủ ngữ pháp" },
  { id: "casual", icon: "💬", label: "Đời thường", desc: "Tự nhiên, thông dụng hàng ngày" },
  { id: "slang", icon: "🔥", label: "Suồng sã", desc: "Tiếng lóng giới trẻ, ngôn ngữ mạng" },
];

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  pinyin?: string;
  translation?: string;
  correction?: string;
}

function TTSButton({ text, colors }: { text: string; colors: any }) {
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

  const play = async () => {
    if (loading || playing) return;
    setLoading(true);
    try {
      await unload();
      const { audioBase64 } = await tts.mutateAsync({ data: { hanzi: text } });
      let uri: string;
      if (Platform.OS === "web") {
        uri = `data:audio/mpeg;base64,${audioBase64}`;
      } else {
        const tmp = FileSystem.cacheDirectory + `tts_chat_${Date.now()}.mp3`;
        await FileSystem.writeAsStringAsync(tmp, audioBase64, { encoding: FileSystem.EncodingType.Base64 });
        uri = tmp;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true, volume: 1.0 });
      soundRef.current = sound;
      setLoading(false);
      setPlaying(true);
      sound.setOnPlaybackStatusUpdate((s) => {
        if ("didJustFinish" in s && s.didJustFinish) { setPlaying(false); unload(); }
      });
    } catch {
      setLoading(false);
      setPlaying(false);
    }
  };

  return (
    <Pressable onPress={play} style={[styles.ttsBtn, { backgroundColor: `${colors.primary}15` }]}>
      {loading
        ? <ActivityIndicator size="small" color={colors.primary} />
        : <Ionicons name={playing ? "volume-high" : "volume-medium-outline"} size={14} color={colors.primary} />}
    </Pressable>
  );
}

function AIMessage({ msg, colors }: { msg: Message; colors: any }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Animated.View entering={FadeInLeft.duration(300)} style={styles.aiMsgWrap}>
      <View style={[styles.aiMsgBubble, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.aiMsgTop}>
          <Text style={[styles.aiMsgChinese, { color: colors.text }]}>{msg.content}</Text>
          <TTSButton text={msg.content} colors={colors} />
        </View>
        <Pressable onPress={() => setExpanded(e => !e)} style={styles.translateToggle}>
          <Text style={[styles.pinyinText, { color: colors.mutedForeground }]}>{msg.pinyin}</Text>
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
        <View style={[styles.correctionBox, { backgroundColor: `#F59E0B15`, borderColor: "#F59E0B40" }]}>
          <Ionicons name="create-outline" size={12} color="#F59E0B" />
          <Text style={[styles.correctionText, { color: "#B45309" }]}>{msg.correction}</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

export default function ChatScreen() {
  const colors = useColors();
  const [selectedPersona, setSelectedPersona] = useState<PersonaId | null>(null);
  const [selectedMode, setSelectedMode] = useState<ModeId>("casual");
  const [started, setStarted] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<ScrollView>(null);

  const chatMutation = useChatWithAI();

  const persona = PERSONAS.find(p => p.id === selectedPersona);

  const startChat = () => {
    if (!selectedPersona) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setMessages([]);
    setStarted(true);
    sendMessage("你好！", true);
  };

  const sendMessage = async (text: string, isGreeting = false) => {
    if (!text.trim() || !selectedPersona) return;
    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: text.trim(),
    };

    const updatedMsgs = isGreeting ? [] : messages;
    if (!isGreeting) setInput("");

    const nextMsgs = [...updatedMsgs, userMsg];
    if (!isGreeting) setMessages(nextMsgs);

    try {
      const res = await chatMutation.mutateAsync({
        data: {
          messages: nextMsgs.map(m => ({ role: m.role, content: m.content })),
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
        correction: res.correction || undefined,
      };

      const withCorrection: Message = isGreeting
        ? userMsg
        : { ...userMsg, correction: res.correction || undefined };

      setMessages(isGreeting
        ? [aiMsg]
        : [...updatedMsgs, withCorrection, aiMsg]);

      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      const errMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: "（Lỗi kết nối. Thử lại nhé！）",
        pinyin: "",
        translation: "",
      };
      setMessages(prev => isGreeting ? [errMsg] : [...prev, userMsg, errMsg]);
    }
  };

  const handleSend = () => {
    if (input.trim()) sendMessage(input.trim());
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
        <ScrollView contentContainerStyle={styles.setupContent} showsVerticalScrollIndicator={false}>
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
                  onPress={() => { setSelectedPersona(p.id); Haptics.selectionAsync(); }}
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
                  onPress={() => { setSelectedMode(m.id); Haptics.selectionAsync(); }}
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
              <Ionicons name="chatbubbles" size={20} color={selectedPersona ? "#FFF" : colors.mutedForeground} />
              <Text style={[styles.startBtnText, { color: selectedPersona ? "#FFF" : colors.mutedForeground }]}>
                {selectedPersona ? `Bắt đầu với ${persona?.name}` : "Chọn nhân vật trước"}
              </Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={["top", "left", "right"]}>
      {/* Header */}
      <View style={[styles.chatHeader, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <Pressable onPress={resetChat} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.primary} />
        </Pressable>
        <View style={styles.chatHeaderInfo}>
          <Text style={styles.chatHeaderEmoji}>{persona?.emoji}</Text>
          <View>
            <Text style={[styles.chatHeaderName, { color: colors.text }]}>{persona?.name}</Text>
            <Text style={[styles.chatHeaderMode, { color: colors.mutedForeground }]}>
              {MODES.find(m => m.id === selectedMode)?.icon} {MODES.find(m => m.id === selectedMode)?.label}
            </Text>
          </View>
        </View>
        {chatMutation.isPending && (
          <ActivityIndicator size="small" color={colors.primary} style={{ marginLeft: "auto" }} />
        )}
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.messagesList}
          contentContainerStyle={styles.messagesContent}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {messages.length === 0 && (
            <View style={styles.emptyChat}>
              <Text style={[styles.emptyChatText, { color: colors.mutedForeground }]}>
                Đang kết nối với {persona?.name}...
              </Text>
            </View>
          )}
          {messages.map((msg) =>
            msg.role === "assistant"
              ? <AIMessage key={msg.id} msg={msg} colors={colors} />
              : <UserMessage key={msg.id} msg={msg} colors={colors} />
          )}
          {chatMutation.isPending && (
            <View style={styles.typingIndicator}>
              <View style={[styles.typingBubble, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.typingText, { color: colors.mutedForeground }]}>{persona?.name} đang trả lời...</Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Input */}
        <View style={[styles.inputRow, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
          <TextInput
            style={[styles.input, { color: colors.text, backgroundColor: colors.muted }]}
            placeholder="Nhập tiếng Trung hoặc tiếng Việt..."
            placeholderTextColor={colors.mutedForeground}
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={300}
            returnKeyType="send"
            onSubmitEditing={handleSend}
          />
          <Pressable
            style={[
              styles.sendBtn,
              { backgroundColor: input.trim() ? colors.primary : colors.muted },
            ]}
            onPress={handleSend}
            disabled={!input.trim() || chatMutation.isPending}
          >
            <Ionicons name="send" size={18} color={input.trim() ? "#FFF" : colors.mutedForeground} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  setupContent: { padding: 20, gap: 24, paddingBottom: 40 },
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
  emptyChat: { alignItems: "center", paddingVertical: 40 },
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
  aiMsgChinese: { fontSize: 18, fontWeight: "700", flex: 1, lineHeight: 26 },
  ttsBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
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
    padding: 12,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 100,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
});
