import 'server-only';
import { GoogleGenAI, Modality } from '@google/genai';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './admin';
import { artPrompt } from '@/board/prompt';

/** Pictures one person can have drawn per day (UTC). Each costs a few cents of Gemini usage. */
export const DAILY_LIMIT = 40;

/**
 * No limit until this time, while Tim sets up his board: midnight Pacific at the end of
 * Dec 21, 2026. After it the daily limit applies again by itself.
 */
export const UNLIMITED_UNTIL = Date.parse('2026-12-22T08:00:00Z');

let client: GoogleGenAI | undefined;

function ai(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

export class LimitError extends Error {}

/**
 * Counts one drawing against today's allowance (stored at drawQuota/{uid}, which the client
 * rules don't expose), throwing LimitError once it's used up.
 */
export async function takeQuota(
  uid: string,
  day = new Date().toISOString().slice(0, 10),
  now = Date.now(),
): Promise<void> {
  // Not counted at all during the unlimited time, so tomorrow's 40 starts fresh.
  if (now < UNLIMITED_UNTIL) return;
  const ref = adminDb().collection('drawQuota').doc(uid);
  await adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = snap.get('day') === day ? Number(snap.get('count') ?? 0) : 0;
    if (used >= DAILY_LIMIT) throw new LimitError(`That's ${DAILY_LIMIT} pictures today. Try again tomorrow.`);
    tx.set(ref, { day, count: used + 1, updatedAt: FieldValue.serverTimestamp() });
  });
}

/** Draws a cartoon and returns it as { mimeType, data (base64) }. */
export async function drawPicture(name: string, description?: string): Promise<{ mimeType: string; data: string }> {
  const model = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';
  const ask = (square: boolean) =>
    ai().models.generateContent({
      model,
      contents: artPrompt(name, description),
      // 512px pictures cost about two thirds of the default 1K size, and bubbles show them small.
      config: {
        responseModalities: [Modality.IMAGE],
        imageConfig: square ? { aspectRatio: '1:1', imageSize: '512' } : { imageSize: '512' },
      },
    });
  let response;
  try {
    response = await ask(true);
  } catch (err) {
    // If the model won't take the square setting, ask without it (still small); the client centres it anyway.
    console.error('draw with 1:1 failed, retrying without it', err);
    response = await ask(false);
  }
  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) return { mimeType: part.inlineData.mimeType ?? 'image/png', data: part.inlineData.data };
  }
  const why = response.candidates?.[0]?.finishReason ?? response.promptFeedback?.blockReason;
  throw new Error(`No picture came back${why ? ` (${why})` : ''}.`);
}
