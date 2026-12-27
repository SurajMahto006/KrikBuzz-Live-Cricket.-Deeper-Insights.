import { env } from '../config/env.js';
import { AppError } from './errors.js';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export interface GeminiJsonRequestOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
  temperature?: number;
  systemInstruction: string;
  userContent: string;
  fetchImpl?: typeof fetch;
}

export interface GeminiJsonResult {
  text: string;
  model: string;
}

/**
 * Shared safe Gemini REST caller for Phase 6 features.
 * - Uses `x-goog-api-key` header (never leaks keys in URL query strings).
 * - Enforces request timeout and output token bounds.
 * - Throws AppError(503, 'AI_UNAVAILABLE') on missing key, timeout, non-2xx, or empty/malformed response.
 */
export async function callGeminiJson(
  options: GeminiJsonRequestOptions,
): Promise<GeminiJsonResult> {
  const apiKey = options.apiKey ?? env.GEMINI_API_KEY;
  const model = options.model ?? DEFAULT_GEMINI_MODEL;
  const timeoutMs = options.timeoutMs ?? 5000;
  const maxOutputTokens = options.maxOutputTokens ?? 256;
  const temperature = options.temperature ?? 0;
  const fetchImpl = options.fetchImpl ?? fetch;

  if (!apiKey || apiKey.trim().length === 0) {
    throw new AppError(
      'AI provider is not configured; request cannot be fulfilled right now',
      503,
      'AI_UNAVAILABLE',
    );
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: options.systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: options.userContent }],
          },
        ],
        generationConfig: {
          temperature,
          maxOutputTokens,
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new AppError(
      isTimeout ? 'AI provider timed out; please try again' : 'AI provider is unavailable',
      503,
      'AI_UNAVAILABLE',
    );
  }

  if (!response.ok) {
    throw new AppError('AI provider returned an error', 503, 'AI_UNAVAILABLE');
  }

  let rawText: string | undefined;
  try {
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  } catch {
    throw new AppError('AI provider returned malformed output', 503, 'AI_UNAVAILABLE');
  }

  if (!rawText || rawText.trim().length === 0) {
    throw new AppError('AI provider returned empty output', 503, 'AI_UNAVAILABLE');
  }

  return {
    text: rawText,
    model,
  };
}
