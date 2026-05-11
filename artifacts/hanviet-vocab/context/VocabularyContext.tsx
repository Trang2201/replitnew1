import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export interface VocabExample {
  chinese: string;
  pinyin: string;
  vietnamese: string;
}

export interface SimilarChar {
  hanzi: string;
  pinyin: string;
  vietnamese: string;
  reason: string;
}

export interface VocabWord {
  hanzi: string;
  pinyin: string;
  vietnamese: string;
  hskLevel: number;
  partOfSpeech: string;
  examples: VocabExample[];
  strokeDescription: string;
  radical: string;
  similarChars: SimilarChar[];
}

export interface StoredWord extends VocabWord {
  id: string;
  sourceId: string;
  addedAt: string;
  reviewCount: number;
  correctCount: number;
  incorrectCount: number;
  lastReviewedAt?: string;
}

export interface Source {
  id: string;
  name: string;
  type: "day" | "novel" | "custom";
  createdAt: string;
  wordCount: number;
}

export interface QuizRecord {
  wordId: string;
  correct: boolean;
  timestamp: string;
  quizType: "meaning" | "hanzi" | "pinyin";
}

interface VocabularyContextValue {
  words: StoredWord[];
  sources: Source[];
  quizHistory: QuizRecord[];
  loading: boolean;
  addWordsFromScan: (
    words: VocabWord[],
    sourceName: string,
    sourceType: "day" | "novel" | "custom"
  ) => Promise<string>;
  addWordsToSource: (words: VocabWord[], sourceId: string) => Promise<void>;
  deleteWord: (wordId: string) => Promise<void>;
  deleteSource: (sourceId: string) => Promise<void>;
  recordQuiz: (record: QuizRecord) => Promise<void>;
  getWordsBySource: (sourceId: string) => StoredWord[];
  getWordsByHsk: (level: number) => StoredWord[];
  getWordsForQuiz: (
    sourceId?: string,
    period?: "day" | "week" | "month"
  ) => StoredWord[];
  updateWordStats: (
    wordId: string,
    correct: boolean
  ) => Promise<void>;
  getTodaySource: () => Source | undefined;
}

const VocabularyContext = createContext<VocabularyContextValue | null>(null);

const WORDS_KEY = "hanviet_words";
const SOURCES_KEY = "hanviet_sources";
const QUIZ_HISTORY_KEY = "hanviet_quiz_history";

export function VocabularyProvider({ children }: { children: React.ReactNode }) {
  const [words, setWords] = useState<StoredWord[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [quizHistory, setQuizHistory] = useState<QuizRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [wordsJson, sourcesJson, historyJson] = await Promise.all([
        AsyncStorage.getItem(WORDS_KEY),
        AsyncStorage.getItem(SOURCES_KEY),
        AsyncStorage.getItem(QUIZ_HISTORY_KEY),
      ]);
      if (wordsJson) setWords(JSON.parse(wordsJson));
      if (sourcesJson) setSources(JSON.parse(sourcesJson));
      if (historyJson) setQuizHistory(JSON.parse(historyJson));
    } catch (e) {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const saveWords = async (newWords: StoredWord[]) => {
    await AsyncStorage.setItem(WORDS_KEY, JSON.stringify(newWords));
  };

  const saveSources = async (newSources: Source[]) => {
    await AsyncStorage.setItem(SOURCES_KEY, JSON.stringify(newSources));
  };

  const saveQuizHistory = async (history: QuizRecord[]) => {
    await AsyncStorage.setItem(QUIZ_HISTORY_KEY, JSON.stringify(history));
  };

  const getTodaySource = useCallback((): Source | undefined => {
    const today = new Date().toISOString().split("T")[0];
    return sources.find(
      (s) => s.type === "day" && s.name === `Ngày ${today}`
    );
  }, [sources]);

  const addWordsFromScan = useCallback(
    async (
      newVocabWords: VocabWord[],
      sourceName: string,
      sourceType: "day" | "novel" | "custom"
    ): Promise<string> => {
      const sourceId =
        Date.now().toString() + Math.random().toString(36).substr(2, 9);

      const newSource: Source = {
        id: sourceId,
        name: sourceName,
        type: sourceType,
        createdAt: new Date().toISOString(),
        wordCount: newVocabWords.length,
      };

      const newWords: StoredWord[] = newVocabWords.map((w) => ({
        ...w,
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        sourceId,
        addedAt: new Date().toISOString(),
        reviewCount: 0,
        correctCount: 0,
        incorrectCount: 0,
      }));

      const updatedSources = [...sources, newSource];
      const updatedWords = [...words, ...newWords];

      setSources(updatedSources);
      setWords(updatedWords);
      await Promise.all([
        saveSources(updatedSources),
        saveWords(updatedWords),
      ]);

      return sourceId;
    },
    [sources, words]
  );

  const addWordsToSource = useCallback(
    async (newVocabWords: VocabWord[], sourceId: string) => {
      const newWords: StoredWord[] = newVocabWords.map((w) => ({
        ...w,
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        sourceId,
        addedAt: new Date().toISOString(),
        reviewCount: 0,
        correctCount: 0,
        incorrectCount: 0,
      }));

      const updatedWords = [...words, ...newWords];
      const updatedSources = sources.map((s) =>
        s.id === sourceId
          ? { ...s, wordCount: s.wordCount + newVocabWords.length }
          : s
      );

      setWords(updatedWords);
      setSources(updatedSources);
      await Promise.all([saveWords(updatedWords), saveSources(updatedSources)]);
    },
    [words, sources]
  );

  const deleteWord = useCallback(
    async (wordId: string) => {
      const updatedWords = words.filter((w) => w.id !== wordId);
      setWords(updatedWords);
      await saveWords(updatedWords);
    },
    [words]
  );

  const deleteSource = useCallback(
    async (sourceId: string) => {
      const updatedSources = sources.filter((s) => s.id !== sourceId);
      const updatedWords = words.filter((w) => w.sourceId !== sourceId);
      setSources(updatedSources);
      setWords(updatedWords);
      await Promise.all([saveSources(updatedSources), saveWords(updatedWords)]);
    },
    [sources, words]
  );

  const recordQuiz = useCallback(
    async (record: QuizRecord) => {
      const updated = [...quizHistory, record];
      setQuizHistory(updated);
      await saveQuizHistory(updated);
    },
    [quizHistory]
  );

  const updateWordStats = useCallback(
    async (wordId: string, correct: boolean) => {
      const updatedWords = words.map((w) => {
        if (w.id !== wordId) return w;
        return {
          ...w,
          reviewCount: w.reviewCount + 1,
          correctCount: correct ? w.correctCount + 1 : w.correctCount,
          incorrectCount: !correct ? w.incorrectCount + 1 : w.incorrectCount,
          lastReviewedAt: new Date().toISOString(),
        };
      });
      setWords(updatedWords);
      await saveWords(updatedWords);
    },
    [words]
  );

  const getWordsBySource = useCallback(
    (sourceId: string) => words.filter((w) => w.sourceId === sourceId),
    [words]
  );

  const getWordsByHsk = useCallback(
    (level: number) => words.filter((w) => w.hskLevel === level),
    [words]
  );

  const getWordsForQuiz = useCallback(
    (sourceId?: string, period?: "day" | "week" | "month") => {
      let filtered = words;

      if (sourceId) {
        filtered = filtered.filter((w) => w.sourceId === sourceId);
      }

      if (period) {
        const now = new Date();
        const cutoff = new Date();
        if (period === "day") cutoff.setDate(now.getDate() - 1);
        else if (period === "week") cutoff.setDate(now.getDate() - 7);
        else if (period === "month") cutoff.setMonth(now.getMonth() - 1);
        filtered = filtered.filter(
          (w) => new Date(w.addedAt) >= cutoff
        );
      }

      // Sort by difficulty: incorrect more → harder → appear first
      return filtered.sort((a, b) => {
        const scoreA =
          a.incorrectCount * 2 - a.correctCount + (10 - a.hskLevel);
        const scoreB =
          b.incorrectCount * 2 - b.correctCount + (10 - b.hskLevel);
        return scoreB - scoreA;
      });
    },
    [words]
  );

  return (
    <VocabularyContext.Provider
      value={{
        words,
        sources,
        quizHistory,
        loading,
        addWordsFromScan,
        addWordsToSource,
        deleteWord,
        deleteSource,
        recordQuiz,
        getWordsBySource,
        getWordsByHsk,
        getWordsForQuiz,
        updateWordStats,
        getTodaySource,
      }}
    >
      {children}
    </VocabularyContext.Provider>
  );
}

export function useVocabulary() {
  const ctx = useContext(VocabularyContext);
  if (!ctx) throw new Error("useVocabulary must be used within VocabularyProvider");
  return ctx;
}
