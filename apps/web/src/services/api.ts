import {
  AskMatchResponseSchema,
  AuthResponseSchema,
  ExternalCommentaryResponseSchema,
  ExternalMatchDetailResponseSchema,
  ExternalMatchListResponseSchema,
  ExternalPlayerResponseSchema,
  HealthResponseSchema,
  InningsSummariesResponseSchema,
  LeaderboardResponseSchema,
  MatchBallsResponseSchema,
  MatchDetailResponseSchema,
  MatchListResponseSchema,
  ProfileResponseSchema,
  SendChatMessageResponseSchema,
  SubmitPredictionResponseSchema,
  type AskMatchResponse,
  type AuthResponse,
  type ChatMessageDto,
  type ContactRequest,
  type ExternalCommentaryResponse,
  type ExternalMatchDetailResponse,
  type ExternalMatchListResponse,
  type ExternalPlayerResponse,
  type ForgotPasswordRequest,
  type HealthResponse,
  type InningsSummaryDto,
  type LeaderboardEntry,
  type LoginRequest,
  type MatchBall,
  type MatchSummary,
  type PredictionDto,
  type PublicUser,
  type ResetPasswordRequest,
  type SignupRequest,
  type SubmitPredictionRequest,
} from '@krikbuzz/shared';
import { z } from 'zod';
import { webEnv } from '../config/env';

const REQUEST_TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly retryAfterSeconds?: number;

  constructor(message: string, status: number, code = 'API_ERROR', retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  timeoutMs?: number;
  signal?: AbortSignal;
}

function buildRequestSignal(timeoutMs: number, externalSignal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) {
    return timeoutSignal;
  }
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([timeoutSignal, externalSignal]);
  }
  return externalSignal;
}

async function apiRequest<TSchema extends z.ZodTypeAny>(
  path: string,
  schema: TSchema,
  options: RequestOptions = {},
): Promise<z.infer<TSchema>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${webEnv.apiBaseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: buildRequestSignal(options.timeoutMs ?? REQUEST_TIMEOUT_MS, options.signal),
    });
  } catch (err) {
    if (options.signal?.aborted) {
      throw new ApiError('Request aborted.', 0, 'ABORTED');
    }
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new ApiError(
      isTimeout
        ? 'Connection timed out. Please try again.'
        : 'Unable to connect right now. Please try again.',
      0,
      isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
    );
  }

  const retryAfterRaw = response.headers.get('Retry-After');
  const retryAfterSeconds =
    retryAfterRaw && /^\d+$/.test(retryAfterRaw) ? Number.parseInt(retryAfterRaw, 10) : undefined;

  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    if (!response.ok) {
      throw new ApiError(`HTTP ${response.status}`, response.status, 'HTTP_ERROR', retryAfterSeconds);
    }
    throw new ApiError('Server returned an invalid JSON response.', response.status, 'INVALID_RESPONSE');
  }

  if (!response.ok) {
    const errPayload = json as { error?: { code?: string; message?: string } };
    const code = errPayload?.error?.code ?? 'API_ERROR';
    const message = errPayload?.error?.message ?? `Request failed (HTTP ${response.status})`;
    throw new ApiError(message, response.status, code, retryAfterSeconds);
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError('Unexpected response format from API.', response.status, 'INVALID_RESPONSE');
  }
  return parsed.data;
}

export async function fetchApiHealth(): Promise<HealthResponse> {
  return apiRequest('/api/health', HealthResponseSchema, { timeoutMs: 6000 });
}

export async function signupApi(input: SignupRequest): Promise<AuthResponse> {
  return apiRequest('/api/auth/signup', AuthResponseSchema, {
    method: 'POST',
    body: input,
  });
}

export async function loginApi(input: LoginRequest): Promise<AuthResponse> {
  return apiRequest('/api/auth/login', AuthResponseSchema, {
    method: 'POST',
    body: input,
  });
}

export async function forgotPasswordApi(input: ForgotPasswordRequest): Promise<void> {
  await apiRequest('/api/auth/forgot-password', z.object({ message: z.string() }), {
    method: 'POST',
    body: input,
  });
}

export async function resetPasswordApi(input: ResetPasswordRequest): Promise<void> {
  await apiRequest('/api/auth/reset-password', z.object({ message: z.string() }), {
    method: 'POST',
    body: input,
  });
}

export async function submitContactApi(input: ContactRequest): Promise<void> {
  await apiRequest('/api/contact', z.object({ message: z.string() }), {
    method: 'POST',
    body: input,
  });
}

export async function fetchExternalPlayer(
  slug: string,
  signal?: AbortSignal,
): Promise<ExternalPlayerResponse> {
  return apiRequest(
    `/api/external/players/${encodeURIComponent(slug)}`,
    ExternalPlayerResponseSchema,
    {
      timeoutMs: 10_000,
      signal,
    },
  );
}

export async function fetchMatches(): Promise<MatchSummary[]> {
  const data = await apiRequest('/api/matches', MatchListResponseSchema);
  return data.matches;
}

export async function fetchMatch(matchId: string): Promise<MatchSummary> {
  const data = await apiRequest(`/api/matches/${encodeURIComponent(matchId)}`, MatchDetailResponseSchema);
  return data.match;
}

export async function fetchMatchBalls(matchId: string, since = 0): Promise<MatchBall[]> {
  const params = new URLSearchParams();
  if (since > 0) params.set('since', String(since));
  const query = params.toString();
  const data = await apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/balls${query ? `?${query}` : ''}`,
    MatchBallsResponseSchema,
  );
  return data.balls;
}

const SimulateResponseSchema = z.object({
  match: MatchDetailResponseSchema.shape.match,
  ball: MatchBallsResponseSchema.shape.balls.element,
});

export async function simulateNextBall(
  matchId: string,
  token: string,
): Promise<{ match: MatchSummary; ball: MatchBall }> {
  return apiRequest(`/api/matches/${encodeURIComponent(matchId)}/simulate`, SimulateResponseSchema, {
    method: 'POST',
    token,
  });
}

export async function submitPrediction(
  matchId: string,
  input: SubmitPredictionRequest,
  token: string,
): Promise<PredictionDto> {
  const data = await apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    SubmitPredictionResponseSchema,
    {
      method: 'POST',
      body: input,
      token,
    },
  );
  return data.prediction;
}

export async function fetchLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const data = await apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    LeaderboardResponseSchema,
  );
  return data.leaderboard;
}

export async function sendChatMessage(
  matchId: string,
  text: string,
  token: string,
): Promise<ChatMessageDto> {
  const data = await apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    SendChatMessageResponseSchema,
    {
      method: 'POST',
      body: { text },
      token,
    },
  );
  return data.message;
}

export async function askMatchQuestion(
  matchId: string,
  question: string,
): Promise<AskMatchResponse> {
  return apiRequest(`/api/matches/${encodeURIComponent(matchId)}/ask`, AskMatchResponseSchema, {
    method: 'POST',
    body: { question },
    timeoutMs: 12_000,
  });
}

export async function fetchInningsSummaries(matchId: string): Promise<InningsSummaryDto[]> {
  const data = await apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/summaries`,
    InningsSummariesResponseSchema,
  );
  return data.summaries;
}

export async function fetchExternalMatches(
  signal?: AbortSignal,
): Promise<ExternalMatchListResponse> {
  return apiRequest('/api/external/matches', ExternalMatchListResponseSchema, {
    timeoutMs: 12_000,
    signal,
  });
}

export async function fetchExternalMatch(
  slug: string,
  signal?: AbortSignal,
): Promise<ExternalMatchDetailResponse> {
  return apiRequest(
    `/api/external/matches/${encodeURIComponent(slug)}`,
    ExternalMatchDetailResponseSchema,
    { timeoutMs: 12_000, signal },
  );
}

export async function fetchExternalCommentary(
  slug: string,
  signal?: AbortSignal,
): Promise<ExternalCommentaryResponse> {
  return apiRequest(
    `/api/external/matches/${encodeURIComponent(slug)}/commentary`,
    ExternalCommentaryResponseSchema,
    { timeoutMs: 12_000, signal },
  );
}

export async function fetchMyProfile(token: string): Promise<PublicUser> {
  const data = await apiRequest('/api/auth/me', ProfileResponseSchema, { token });
  return data.user;
}

export async function updateMyProfile(name: string, token: string): Promise<PublicUser> {
  const data = await apiRequest('/api/auth/me', ProfileResponseSchema, {
    method: 'PATCH',
    body: { name },
    token,
  });
  return data.user;
}
