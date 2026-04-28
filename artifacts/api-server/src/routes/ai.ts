import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { toFile } from "openai";
import { ai } from "@workspace/integrations-gemini-ai";
import { TranscribeAudioBody, MoodMatchBody, WishlistRecommendBody, PolishThoughtsBody } from "@workspace/api-zod";
import { Buffer } from "node:buffer";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500";

const router = Router();

router.post("/ai/transcribe", async (req, res) => {
  try {
    const parsed = TranscribeAudioBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid body" });
      return;
    }
    const { audioBase64, mimeType } = parsed.data;
    const audioBuffer = Buffer.from(audioBase64, "base64");

    const baseMime = (mimeType || "audio/webm").split(";")[0].trim();
    const filename = baseMime.includes("mp4") ? "audio.mp4"
      : baseMime.includes("ogg") ? "audio.ogg"
      : baseMime.includes("mp3") || baseMime.includes("mpeg") ? "audio.mp3"
      : "audio.webm";

    const audioFile = await toFile(audioBuffer, filename, { type: baseMime });

    const transcription = await openai.audio.transcriptions.create({
      model: "gpt-4o-mini-transcribe",
      file: audioFile,
      response_format: "text",
    });

    const text = typeof transcription === "string" ? transcription : (transcription as { text?: string }).text ?? "";
    res.json({ text });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    req.log.error({ err, message }, "Transcription error");
    res.status(500).json({ error: "Transcription failed", detail: message });
  }
});

router.post("/ai/mood-match", async (req, res) => {
  try {
    const parsed = MoodMatchBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid body" });
      return;
    }
    const { mood, genre, type } = parsed.data;

    const mediaTypeStr =
      type === "tv_show" ? "TV show" : type === "movie" ? "movie" : "TV show or movie";

    const prompt = `You are a media recommendation expert. The user is feeling "${mood}" and wants to watch something in the "${genre}" genre (${mediaTypeStr}).

Suggest 3 specific ${mediaTypeStr}s that perfectly match this mood. For each suggestion, provide:
1. An exact title (real title that exists on TMDB)
2. The media type (tv_show or movie)
3. A brief 1-2 sentence description
4. A specific reason why it matches this mood

Respond ONLY with valid JSON in this exact format:
{
  "suggestions": [
    {
      "title": "exact title",
      "type": "tv_show or movie",
      "description": "brief description",
      "matchReason": "why this matches the mood"
    }
  ],
  "reasoning": "brief overall explanation of why these choices match the mood"
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { maxOutputTokens: 8192, responseMimeType: "application/json" },
    });

    const text = response.text ?? "{}";
    let result: { suggestions: Array<{ title: string; type: string; description: string; matchReason: string }>; reasoning: string };
    try {
      result = JSON.parse(text);
    } catch {
      res.status(500).json({ error: "AI response parsing failed" });
      return;
    }

    const tmdbKey = process.env.TMDB_API_KEY;
    if (tmdbKey) {
      const enriched = await Promise.all(
        (result.suggestions || []).map(async (s) => {
          try {
            const mediaType = s.type === "tv_show" ? "tv" : "movie";
            const url = `${TMDB_BASE}/search/${mediaType}?api_key=${tmdbKey}&query=${encodeURIComponent(s.title)}&page=1`;
            const resp = await fetch(url);
            const data = (await resp.json()) as { results?: Array<{ id: number; poster_path?: string }> };
            const first = data.results?.[0];
            return {
              ...s,
              tmdbId: first?.id ?? null,
              posterUrl: first?.poster_path ? `${TMDB_IMAGE_BASE}${first.poster_path}` : null,
            };
          } catch {
            return { ...s, tmdbId: null, posterUrl: null };
          }
        })
      );
      res.json({ suggestions: enriched, reasoning: result.reasoning || "" });
    } else {
      res.json({
        suggestions: (result.suggestions || []).map((s) => ({
          ...s,
          tmdbId: null,
          posterUrl: null,
        })),
        reasoning: result.reasoning || "",
      });
    }
  } catch (err) {
    req.log.error({ err }, "Mood match error");
    res.status(500).json({ error: "AI request failed" });
  }
});

router.post("/ai/wishlist-recommend", async (req, res) => {
  try {
    const parsed = WishlistRecommendBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid body" });
      return;
    }
    const { mood, wishlistItems } = parsed.data;

    if (wishlistItems.length === 0) {
      res.status(400).json({ error: "Wishlist is empty" });
      return;
    }

    const itemList = wishlistItems
      .map((item, i) => `${i + 1}. "${item.title}" (${item.type === "tv_show" ? "TV Show" : item.type === "movie" ? "Movie" : "Podcast"}, ${item.genre})`)
      .join("\n");

    const moodStr = mood === "any" ? "open to anything" : `feeling ${mood}`;

    const prompt = `You are a media recommendation expert helping someone decide what to watch next from their personal wishlist.

The user is ${moodStr} right now.

Their wishlist:
${itemList}

Based on their current mood and the options available, recommend which ONE item they should watch next. Also suggest a runner-up.

Respond ONLY with valid JSON in this exact format:
{
  "recommendedTitle": "exact title from the list",
  "reason": "2-3 sentence explanation of why this is the perfect choice for their current mood",
  "runnerUp": "exact title from the list or null",
  "runnerUpReason": "brief reason or null"
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { maxOutputTokens: 1024, responseMimeType: "application/json" },
    });

    const text = response.text ?? "{}";
    let result: { recommendedTitle: string; reason: string; runnerUp?: string | null; runnerUpReason?: string | null };
    try {
      result = JSON.parse(text);
    } catch {
      res.status(500).json({ error: "AI response parsing failed" });
      return;
    }

    res.json({
      recommendedTitle: result.recommendedTitle || wishlistItems[0].title,
      reason: result.reason || "",
      runnerUp: result.runnerUp || null,
      runnerUpReason: result.runnerUpReason || null,
    });
  } catch (err) {
    req.log.error({ err }, "Wishlist recommend error");
    res.status(500).json({ error: "AI request failed" });
  }
});

router.post("/ai/polish-thoughts", async (req, res) => {
  try {
    const parsed = PolishThoughtsBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid body" });
      return;
    }
    const { thoughts, title, mediaType } = parsed.data;

    const mediaLabel = mediaType === "tv_show" ? "TV show" : mediaType === "movie" ? "movie" : mediaType === "podcast" ? "podcast" : "media";
    const contextStr = title ? ` about the ${mediaLabel} "${title}"` : "";

    const prompt = `You are helping someone write a polished review or journal entry${contextStr}.

Here are their raw notes:
"${thoughts}"

Rewrite this into a well-written, engaging 2-4 sentence review that:
- Keeps the person's original opinions and feelings intact
- Sounds natural and personal (first person, conversational but polished)
- Captures the key points they made
- Does NOT add opinions or facts they didn't mention

Reply with ONLY the polished text. No quotes, no labels, no preamble — just the improved sentences.`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { maxOutputTokens: 1024 },
    });

    let polishedText = (response.text ?? "").trim();

    if (!polishedText) {
      const parts = response.candidates?.[0]?.content?.parts;
      if (parts?.length) {
        polishedText = parts.map((p: { text?: string }) => p.text ?? "").join("").trim();
      }
    }

    if (!polishedText) {
      req.log.warn({ polishedText }, "Polish thoughts: empty AI response");
      res.status(500).json({ error: "AI returned empty response" });
      return;
    }
    res.json({ polishedText });
  } catch (err) {
    req.log.error({ err }, "Polish thoughts error");
    res.status(500).json({ error: "AI request failed" });
  }
});

export default router;
