import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { ensureCompatibleFormat, speechToText, textToSpeech } from "@workspace/integrations-openai-ai-server/audio";
import { AnalyzeImageBody, AnalyzeTextBody, ScorePronunciationBody, TTSBody, ChatBody } from "@workspace/api-zod";

const router = Router();

const PERSONAS: Record<string, { name: string; gender: string; systemDesc: string }> = {
  friend_f: {
    name: "Linh",
    gender: "nữ",
    systemDesc: "Bạn là Linh, một cô gái Trung Quốc 22 tuổi, vui vẻ, thân thiện, hay cười. Bạn nói chuyện như người bạn thân.",
  },
  friend_m: {
    name: "Hào",
    gender: "nam",
    systemDesc: "Bạn là Hào, một chàng trai Trung Quốc 23 tuổi, hài hước, thoải mái, thích nói chuyện vui.",
  },
  teacher_f: {
    name: "Cô Trần",
    gender: "nữ",
    systemDesc: "Bạn là cô Trần, giáo viên tiếng Trung 35 tuổi, kiên nhẫn, cẩn thận, luôn giải thích rõ ràng.",
  },
  teacher_m: {
    name: "Thầy Vương",
    gender: "nam",
    systemDesc: "Bạn là thầy Vương, giáo viên tiếng Trung 40 tuổi, nghiêm túc, học thuật, hay dùng ví dụ thực tế.",
  },
  colleague_f: {
    name: "Tiểu Lý",
    gender: "nữ",
    systemDesc: "Bạn là Tiểu Lý, đồng nghiệp nữ 28 tuổi trong công ty, lịch sự, chuyên nghiệp nhưng thân thiện.",
  },
  boss_m: {
    name: "Giám đốc Trương",
    gender: "nam",
    systemDesc: "Bạn là Giám đốc Trương, sếp nam 45 tuổi, nghiêm khắc, đòi hỏi cao, nói chuyện ngắn gọn và trực tiếp.",
  },
  girlfriend: {
    name: "Tiểu Yến",
    gender: "nữ",
    systemDesc: "Bạn là Tiểu Yến, bạn gái người Trung Quốc 23 tuổi của người dùng. Bạn ngọt ngào, hay nũng nịu, quan tâm, thỉnh thoảng cũng hay hờn dỗi đáng yêu. Gọi người dùng là '宝贝' (bǎobèi) hoặc '亲爱的' (qīn'ài de). Nói chuyện tình cảm, ấm áp, đôi khi dùng emoji trái tim.",
  },
  boyfriend: {
    name: "Tiểu Long",
    gender: "nam",
    systemDesc: "Bạn là Tiểu Long, bạn trai người Trung Quốc 24 tuổi của người dùng. Bạn điềm tĩnh, lãng mạn theo kiểu con trai, hay trêu đùa nhẹ, luôn quan tâm và bảo vệ. Gọi người dùng là '宝贝' (bǎobèi) hoặc '小可爱' (xiǎo kě'ài). Nói chuyện tự nhiên, ấm áp, đôi khi pha chút hài hước nhẹ nhàng.",
  },
};

const MODES: Record<string, string> = {
  formal: "Sử dụng tiếng Trung chuẩn mực theo giáo trình (普通话), câu đầy đủ, ngữ pháp chính xác.",
  casual: "Sử dụng tiếng Trung đời thường, tự nhiên, có thể rút gọn câu, dùng từ thông dụng hàng ngày.",
  slang: "Sử dụng tiếng Trung suồng sã, ngôn ngữ giới trẻ, có thể dùng từ lóng (网络用语), emoji ký tự, câu ngắn gọn.",
};

router.post("/ai/chat", async (req, res) => {
  const parseResult = ChatBody.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { messages, persona, mode } = parseResult.data;
  const personaInfo = PERSONAS[persona] ?? PERSONAS.friend_f;
  const modeDesc = MODES[mode] ?? MODES.casual;

  req.log.info({ persona, mode, msgCount: messages.length }, "chat requested");

  const systemPrompt = `${personaInfo.systemDesc}

${modeDesc}

QUY TẮC QUAN TRỌNG:
- Luôn trả lời bằng tiếng Trung (nếu người dùng viết tiếng Việt hoặc tiếng Anh, hãy trả lời tiếng Trung và nhẹ nhàng khuyến khích họ dùng tiếng Trung)
- Trả về JSON thuần túy với cấu trúc: {"reply": "câu trả lời tiếng Trung", "pinyin": "phiên âm pinyin đầy đủ", "translation": "bản dịch tiếng Việt", "correction": "sửa lỗi nếu người dùng viết tiếng Trung sai ngữ pháp/từ vựng, để trống nếu đúng"}
- Giữ câu trả lời vừa phải, tự nhiên, đúng với tính cách của bạn
- Nếu người dùng viết tiếng Trung có lỗi, điền vào trường "correction" câu đúng và giải thích ngắn
- Không dùng markdown trong JSON`;

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-5.4",
      messages: [
        { role: "system", content: systemPrompt },
        ...messages.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
      ],
      max_completion_tokens: 512,
      response_format: { type: "json_object" },
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      res.status(500).json({ error: "AI không trả về kết quả" });
      return;
    }

    const result = JSON.parse(content);
    res.json({
      reply: result.reply ?? "",
      pinyin: result.pinyin ?? "",
      translation: result.translation ?? "",
      correction: result.correction ?? "",
    });
  } catch (err) {
    req.log?.error({ err }, "chat failed");
    res.status(500).json({ error: "Lỗi hội thoại AI" });
  }
});

router.post("/ai/tts", async (req, res) => {
  const parseResult = TTSBody.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { hanzi, voice = "alloy" } = parseResult.data;
  req.log.info({ hanzi, voice }, "tts requested");

  try {
    const audioBuffer = await textToSpeech(hanzi, voice as any, "mp3");
    const audioBase64 = audioBuffer.toString("base64");
    res.json({ audioBase64, mimeType: "audio/mpeg" });
  } catch (err) {
    req.log?.error({ err }, "TTS failed");
    res.status(500).json({ error: "Lỗi tạo âm thanh mẫu" });
  }
});

router.post("/ai/analyze-image", async (req, res) => {
  const parseResult = AnalyzeImageBody.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const rawBase64 = parseResult.data.imageBase64;
  const mimeType = parseResult.data.mimeType;

  // Strip whitespace/newlines that break OpenAI's base64 decoder
  const imageBase64 = rawBase64.replace(/[\s\r\n]/g, "");

  req.log.info(
    { rawLen: rawBase64.length, cleanLen: imageBase64.length, mime: mimeType },
    "analyze-image received"
  );

  if (imageBase64.length < 100) {
    req.log.warn({ cleanLen: imageBase64.length }, "base64 too short");
    res.status(400).json({ error: "Dữ liệu hình ảnh không hợp lệ hoặc bị trống" });
    return;
  }

  // Determine a safe MIME type OpenAI accepts
  const safeMime = ["image/jpeg", "image/png", "image/gif", "image/webp"].includes(mimeType)
    ? mimeType
    : "image/jpeg";

  try {
    const systemPrompt = `Bạn là một chuyên gia ngôn ngữ Trung-Việt. Hãy phân tích hình ảnh và trả về JSON với cấu trúc sau. QUAN TRỌNG: Chỉ trả về JSON thuần túy, không có markdown.

Cấu trúc JSON yêu cầu:
{
  "rawText": "toàn bộ văn bản tiếng Trung trong ảnh",
  "translation": "bản dịch đầy đủ sang tiếng Việt",
  "words": [
    {
      "hanzi": "字",
      "pinyin": "zì",
      "vietnamese": "chữ",
      "hskLevel": 1,
      "partOfSpeech": "danh từ",
      "examples": [
        {
          "chinese": "这个字很难写。",
          "pinyin": "Zhège zì hěn nán xiě.",
          "vietnamese": "Chữ này rất khó viết."
        },
        {
          "chinese": "请写下你的名字。",
          "pinyin": "Qǐng xiě xià nǐ de míngzì.",
          "vietnamese": "Hãy viết tên của bạn."
        }
      ],
      "strokeDescription": "Bộ thủ: 子 (tử). Viết từ trên xuống dưới, nét ngang trước nét dọc.",
      "radical": "子",
      "similarChars": [
        {
          "hanzi": "学",
          "pinyin": "xué",
          "vietnamese": "học",
          "reason": "Cùng chứa bộ 子, dễ nhầm lẫn"
        }
      ]
    }
  ]
}

Quy tắc:
- Chỉ lấy các từ/cụm từ có nghĩa quan trọng (danh từ, động từ, tính từ), bỏ hư từ đơn giản
- HSK level 1-9 (1=dễ nhất, 9=khó nhất)
- Mỗi từ phải có đúng 2 câu ví dụ
- similarChars: 2-3 chữ có bộ thủ gần giống HOẶC nghĩa tương tự
- strokeDescription: mô tả bộ thủ chính và thứ tự nét ngắn gọn bằng tiếng Việt`;

    const completion = await openai.chat.completions.create({
      model: "gpt-5.4",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:${safeMime};base64,${imageBase64}`,
                detail: "high",
              },
            },
            {
              type: "text",
              text: systemPrompt,
            },
          ],
        },
      ],
      max_completion_tokens: 8192,
      response_format: { type: "json_object" },
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      res.status(500).json({ error: "AI không trả về kết quả" });
      return;
    }

    const result = JSON.parse(content);

    if (!result.rawText || !result.translation || !Array.isArray(result.words)) {
      res.status(500).json({ error: "Định dạng kết quả AI không hợp lệ" });
      return;
    }

    res.json(result);
  } catch (err) {
    req.log?.error({ err }, "AI analyze-image failed");
    res.status(500).json({ error: "Lỗi phân tích hình ảnh" });
  }
});

router.post("/ai/score-pronunciation", async (req, res) => {
  req.log.info(
    {
      bodyKeys: Object.keys(req.body ?? {}),
      hasAudio: !!req.body?.audioBase64,
      audioLen: typeof req.body?.audioBase64 === "string" ? req.body.audioBase64.length : -1,
      mimeType: req.body?.mimeType,
      expectedHanzi: req.body?.expectedHanzi,
      expectedPinyin: req.body?.expectedPinyin,
      contentType: req.headers["content-type"],
    },
    "score-pronunciation raw body"
  );

  const parseResult = ScorePronunciationBody.safeParse(req.body);
  if (!parseResult.success) {
    req.log.warn({ errors: parseResult.error.errors }, "score-pronunciation zod validation failed");
    res.status(400).json({ error: "Invalid request body", details: parseResult.error.errors });
    return;
  }

  const { audioBase64, mimeType, expectedHanzi, expectedPinyin } = parseResult.data;

  if (!audioBase64 || audioBase64.length < 100) {
    req.log.warn({ audioLen: audioBase64.length }, "score-pronunciation audio too short");
    res.status(400).json({ error: "Dữ liệu âm thanh không hợp lệ" });
    return;
  }

  req.log.info({ audioLen: audioBase64.length, expectedHanzi }, "score-pronunciation received");

  try {
    const rawBuffer = Buffer.from(audioBase64, "base64");
    const { buffer, format } = await ensureCompatibleFormat(rawBuffer);

    req.log.info({ originalMime: mimeType, convertedFormat: format, bufLen: buffer.length }, "audio converted");

    const transcribedText = (await speechToText(buffer, format)).trim();

    req.log.info({ transcribedText, expectedHanzi }, "whisper transcription done");

    const scoringPrompt = `Bạn là giáo viên tiếng Trung chấm điểm phát âm. Hãy trả về JSON thuần túy, không markdown.

Từ/câu cần đọc: "${expectedHanzi}" (pinyin: ${expectedPinyin})
Whisper nghe được: "${transcribedText}"

Phân tích và chấm điểm:
- Nếu transcribedText giống expectedHanzi hoàn toàn: score 90-100
- Nếu giống phần lớn (>70% chữ): score 70-89
- Nếu giống một phần (30-70%): score 40-69
- Nếu khác hoàn toàn hoặc trống: score 0-39

Trả về JSON:
{
  "score": <số nguyên 0-100>,
  "grade": <"S" nếu ≥90, "A" nếu 80-89, "B" nếu 70-79, "C" nếu 50-69, "D" nếu <50>,
  "feedback": "<1-2 câu động viên bằng tiếng Việt, cụ thể và thực tế>",
  "details": "<phân tích ngắn: chữ nào đúng, chữ nào sai hoặc phát âm chưa rõ, bằng tiếng Việt>"
}`;

    const scoring = await openai.chat.completions.create({
      model: "gpt-5.4",
      messages: [{ role: "user", content: scoringPrompt }],
      max_completion_tokens: 512,
      response_format: { type: "json_object" },
    });

    const content = scoring.choices[0]?.message?.content;
    if (!content) {
      res.status(500).json({ error: "AI không trả về kết quả" });
      return;
    }

    const result = JSON.parse(content);

    res.json({
      score: Math.min(100, Math.max(0, Number(result.score) || 0)),
      grade: result.grade ?? "D",
      transcribedText,
      feedback: result.feedback ?? "Hãy thử lại!",
      details: result.details ?? "",
    });
  } catch (err) {
    req.log?.error({ err }, "AI score-pronunciation failed");
    res.status(500).json({ error: "Lỗi chấm điểm phát âm" });
  }
});

const TEXT_SYSTEM_PROMPT = `Bạn là một chuyên gia ngôn ngữ Trung-Việt. Hãy phân tích đoạn văn bản tiếng Trung và trả về JSON với cấu trúc sau. QUAN TRỌNG: Chỉ trả về JSON thuần túy, không có markdown.

Cấu trúc JSON yêu cầu:
{
  "rawText": "toàn bộ văn bản tiếng Trung gốc",
  "translation": "bản dịch đầy đủ sang tiếng Việt",
  "words": [
    {
      "hanzi": "字",
      "pinyin": "zì",
      "vietnamese": "chữ",
      "hskLevel": 1,
      "partOfSpeech": "danh từ",
      "examples": [
        {
          "chinese": "这个字很难写。",
          "pinyin": "Zhège zì hěn nán xiě.",
          "vietnamese": "Chữ này rất khó viết."
        },
        {
          "chinese": "请写下你的名字。",
          "pinyin": "Qǐng xiě xià nǐ de míngzì.",
          "vietnamese": "Hãy viết tên của bạn."
        }
      ],
      "strokeDescription": "Bộ thủ: 子 (tử). Viết từ trên xuống dưới.",
      "radical": "子",
      "similarChars": [
        {
          "hanzi": "学",
          "pinyin": "xué",
          "vietnamese": "học",
          "reason": "Cùng chứa bộ 子, dễ nhầm lẫn"
        }
      ]
    }
  ]
}

Quy tắc:
- Chỉ lấy các từ/cụm từ có nghĩa quan trọng (danh từ, động từ, tính từ), bỏ hư từ đơn giản
- HSK level 1-9 (1=dễ nhất, 9=khó nhất)
- Mỗi từ phải có đúng 2 câu ví dụ
- similarChars: 2-3 chữ có bộ thủ gần giống HOẶC nghĩa tương tự
- strokeDescription: mô tả bộ thủ chính và thứ tự nét ngắn gọn bằng tiếng Việt`;

router.post("/ai/analyze-text", async (req, res) => {
  const parseResult = AnalyzeTextBody.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { text } = parseResult.data;

  if (!text.trim() || text.trim().length < 1) {
    res.status(400).json({ error: "Văn bản không được để trống" });
    return;
  }

  req.log.info({ textLen: text.length }, "analyze-text received");

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-5.4",
      messages: [
        {
          role: "user",
          content: `${TEXT_SYSTEM_PROMPT}\n\nVăn bản cần phân tích:\n${text}`,
        },
      ],
      max_completion_tokens: 8192,
      response_format: { type: "json_object" },
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      res.status(500).json({ error: "AI không trả về kết quả" });
      return;
    }

    const result = JSON.parse(content);

    if (!result.rawText || !result.translation || !Array.isArray(result.words)) {
      res.status(500).json({ error: "Định dạng kết quả AI không hợp lệ" });
      return;
    }

    res.json(result);
  } catch (err) {
    req.log?.error({ err }, "AI analyze-text failed");
    res.status(500).json({ error: "Lỗi phân tích văn bản" });
  }
});

export default router;
