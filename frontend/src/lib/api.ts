import { API_ROUTES } from '../../../API_CONTRACT';
import type {
  ApiResponse,
  CorridorStateResponse,
  OptimizeRequest,
  OptimizeResponse,
} from '../../../API_CONTRACT';
import { corridorFixture, optimizeFixture } from '../mocks/fixtures';

export type ApiResult<T> = {
  response: ApiResponse<T>;
  mocked: boolean;
};

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const envMock = process.env.MOCK_MODE !== 'false';

export function isRuntimeMock(search: string): boolean {
  return new URLSearchParams(search).get('mock') === '1';
}

async function request<T>(path: string, init?: RequestInit, forceMock = false): Promise<ApiResult<T>> {
  if (envMock || forceMock) {
    return { response: { ok: true, data: undefined, mocked: true } as ApiResponse<T>, mocked: true };
  }

  try {
    const result = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      cache: 'no-store',
    });
    const response = (await result.json()) as ApiResponse<T>;
    if (!result.ok || !response.ok || response.data === undefined) {
      throw new Error(response.error?.message ?? `Request failed (${result.status})`);
    }
    return { response, mocked: response.mocked === true };
  } catch {
    return { response: { ok: true, data: undefined, mocked: true } as ApiResponse<T>, mocked: true };
  }
}

export async function getCorridorState(forceMock = false): Promise<ApiResult<CorridorStateResponse>> {
  const result = await request<CorridorStateResponse>(
    `${API_ROUTES.CORRIDOR_STATE}?corridor=east_africa_kenya&cluster=food&timeline=slow_drought_2_4m${forceMock ? '&mock=1' : ''}`,
    undefined,
    forceMock,
  );
  if (result.mocked || !result.response.data) {
    return { response: { ok: true, data: corridorFixture, mocked: true }, mocked: true };
  }
  return result;
}

export async function optimize(requestBody: OptimizeRequest, forceMock = false): Promise<ApiResult<OptimizeResponse>> {
  const result = await request<OptimizeResponse>(
    API_ROUTES.OPTIMIZE,
    { method: 'POST', body: JSON.stringify({ ...requestBody, mock: forceMock || requestBody.mock }) },
    forceMock,
  );
  if (result.mocked || !result.response.data) {
    return { response: { ok: true, data: optimizeFixture(requestBody), mocked: true }, mocked: true };
  }
  return result;
}
