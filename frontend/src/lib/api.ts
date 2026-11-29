import { API_ROUTES } from '../../../API_CONTRACT';
import type {
  AidCluster,
  ApiResponse,
  CorridorStateResponse,
  HazardTimeline,
  NeedTicket,
  OptimizeRequest,
  OptimizeResponse,
  ParseTicketRequest,
  ParseTicketResponse,
  RegionCorridorId,
  WaiverBriefRequest,
  WaiverBriefResponse,
} from '../../../API_CONTRACT';
import { corridorFixture, optimizeFixture } from '../mocks/fixtures';

export type ApiResult<T> = {
  response: ApiResponse<T>;
  mocked: boolean;
};

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000').replace(/\/$/, '');

export function isRuntimeMock(search: string): boolean {
  return new URLSearchParams(search).get('mock') === '1';
}

async function request<T>(path: string, init?: RequestInit, forceMock = false): Promise<ApiResult<T>> {
  if (forceMock) {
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

export async function getCorridorState(
  corridor: RegionCorridorId = 'south_asia_up_bihar',
  cluster: AidCluster = 'food',
  timeline: HazardTimeline = 'slow_drought_2_4m',
  forceMock = false,
): Promise<ApiResult<CorridorStateResponse>> {
  const qs = new URLSearchParams({
    corridor,
    cluster,
    timeline,
    ...(forceMock ? { mock: '1' } : {}),
  });
  const result = await request<CorridorStateResponse>(
    `${API_ROUTES.CORRIDOR_STATE}?${qs.toString()}`,
    undefined,
    forceMock,
  );
  if (!result.response.data) {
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
  if (!result.response.data) {
    return { response: { ok: true, data: optimizeFixture(requestBody), mocked: true }, mocked: true };
  }
  return result;
}

export async function parseTicket(
  req: ParseTicketRequest,
  forceMock = false,
): Promise<ApiResult<ParseTicketResponse>> {
  const result = await request<ParseTicketResponse>(
    API_ROUTES.TICKETS_PARSE,
    { method: 'POST', body: JSON.stringify(req) },
    forceMock,
  );
  if (!result.response.data) {
    const fallbackTicket: NeedTicket = {
      id: `TKT-DEMO-${Math.floor(Math.random() * 900 + 100)}`,
      ngoName: req.ngoName || 'Field Relief Partner',
      districtId: req.corridor === 'south_asia_up_bihar' ? 'in_sitapur' : 'ke_turkana',
      cluster: 'food',
      item: 'Staple Grain',
      quantityKg: 5000,
      urgency: 'critical',
      status: 'matched',
      matchedWarehouseId: req.corridor === 'south_asia_up_bihar' ? 'wh_lucknow_hub' : 'wh_nairobi_central',
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(req.rawText)}`,
      rawIntakeText: req.rawText,
      createdAt: new Date().toISOString(),
    };
    return {
      response: {
        ok: true,
        mocked: true,
        data: {
          ticket: fallbackTicket,
          parsedFields: {
            districtName: req.corridor === 'south_asia_up_bihar' ? 'Sitapur (UP)' : 'Turkana (Lodwar)',
            item: 'Staple Grain',
            quantityKg: 5000,
            cluster: 'food',
            urgency: 'critical',
          },
        },
      },
      mocked: true,
    };
  }
  return result;
}

export async function fulfillTicket(
  ticketId: string,
  warehouseId?: string,
  forceMock = false,
): Promise<ApiResult<NeedTicket>> {
  const result = await request<NeedTicket>(
    API_ROUTES.TICKETS_FULFILL,
    { method: 'POST', body: JSON.stringify({ ticketId, warehouseId }) },
    forceMock,
  );
  return result;
}

export async function createWaiverBrief(
  req: WaiverBriefRequest,
  forceMock = false,
): Promise<ApiResult<WaiverBriefResponse>> {
  const result = await request<WaiverBriefResponse>(
    API_ROUTES.WAIVER_BRIEF,
    { method: 'POST', body: JSON.stringify(req) },
    forceMock,
  );
  if (!result.response.data) {
    return {
      response: {
        ok: true,
        mocked: true,
        data: {
          title: 'Anticipatory Flexibility Waiver Brief',
          summary: `Unlocking +${req.earmarkingOpportunityCostChildren.toLocaleString()} children reached ($${req.earmarkingOpportunityCostUsd.toLocaleString()} saved) at ${req.savingsToInvestmentRatio.toFixed(2)}x ROI.`,
          bodyMarkdown: `Temporarily lifting geographic earmarking unlocks +${req.earmarkingOpportunityCostChildren.toLocaleString()} additional children reached ($${req.earmarkingOpportunityCostUsd.toLocaleString()} avoided surge cost) at a ${req.savingsToInvestmentRatio.toFixed(2)}x savings-to-investment ratio (BCG/PwC benchmark: $1.50 median / $2.60 mean).`,
        },
      },
      mocked: true,
    };
  }
  return result;
}
