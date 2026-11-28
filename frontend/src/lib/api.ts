import { API_ROUTES } from '../../../API_CONTRACT';
import type {
  ApiResponse,
  CorridorStateResponse,
  HazardTimeline,
  AidCluster,
  OptimizeRequest,
  OptimizeResponse,
  RegionCorridorId,
  WaiverBriefRequest,
  WaiverBriefResponse,
} from '../../../API_CONTRACT';
import { corridorFixture, optimizeFixture } from '../mocks/fixtures';

export type ApiSource = 'live' | 'backend-mock' | 'offline-fallback';

export type ApiResult<T> = {
  response: ApiResponse<T>;
  source: ApiSource;
  fallbackReason?: string;
};

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000').replace(/\/$/, '');
const configuredMock = process.env.NEXT_PUBLIC_MOCK_MODE?.trim().toLowerCase() === 'true';

export function isRuntimeMock(search: string): boolean {
  return new URLSearchParams(search).get('mock') === '1';
}

function responseError(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const body = payload as { error?: { message?: unknown }; detail?: unknown };
    if (typeof body.error?.message === 'string') return body.error.message;
    if (typeof body.detail === 'string') return body.detail;
  }
  return `Backend request failed (HTTP ${status})`;
}

async function request<T>(
  path: string,
  init: RequestInit,
  fallback: () => T,
  signal?: AbortSignal,
): Promise<ApiResult<T>> {
  try {
    const result = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init.headers },
      cache: 'no-store',
      signal,
    });
    const payload = (await result.json()) as ApiResponse<T>;
    if (!result.ok || !payload.ok || payload.data === undefined) {
      throw new Error(responseError(payload, result.status));
    }
    return {
      response: payload,
      source: payload.mocked === true ? 'backend-mock' : 'live',
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Unknown network error';
    return {
      response: { ok: true, data: fallback(), mocked: true },
      source: 'offline-fallback',
      fallbackReason: reason,
    };
  }
}

export type CorridorQuery = {
  corridor?: RegionCorridorId;
  cluster?: AidCluster;
  timeline?: HazardTimeline;
};

export async function getCorridorState(
  query: CorridorQuery = {},
  forceMock = false,
  signal?: AbortSignal,
): Promise<ApiResult<CorridorStateResponse>> {
  const requestedMock = configuredMock || forceMock;
  const params = new URLSearchParams({
    corridor: query.corridor ?? 'east_africa_kenya',
    cluster: query.cluster ?? 'food',
    timeline: query.timeline ?? 'slow_drought_2_4m',
    mock: String(requestedMock),
  });
  return request(
    `${API_ROUTES.CORRIDOR_STATE}?${params.toString()}`,
    { method: 'GET' },
    () => corridorFixture,
    signal,
  );
}

export async function optimize(
  requestBody: OptimizeRequest,
  forceMock = false,
  signal?: AbortSignal,
): Promise<ApiResult<OptimizeResponse>> {
  const requestedMock = configuredMock || forceMock;
  return request(
    API_ROUTES.OPTIMIZE,
    {
      method: 'POST',
      body: JSON.stringify({ ...requestBody, mock: requestedMock }),
    },
    () => optimizeFixture({ ...requestBody, mock: requestedMock }),
    signal,
  );
}

/** Waiver text is source-backed by the API; do not synthesize a letter during offline fallback. */
export async function createWaiverBrief(
  requestBody: WaiverBriefRequest,
  signal?: AbortSignal,
): Promise<ApiResult<WaiverBriefResponse>> {
  try {
    const result = await fetch(`${apiBaseUrl}${API_ROUTES.WAIVER_BRIEF}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      cache: 'no-store',
      signal,
    });
    const payload = (await result.json()) as ApiResponse<WaiverBriefResponse>;
    if (!result.ok || !payload.ok || payload.data === undefined) {
      throw new Error(responseError(payload, result.status));
    }
    return { response: payload, source: payload.mocked === true ? 'backend-mock' : 'live' };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Unknown network error';
    return {
      response: { ok: false, error: { code: 'offline_fallback', message: reason } },
      source: 'offline-fallback',
      fallbackReason: reason,
    };
  }
}
