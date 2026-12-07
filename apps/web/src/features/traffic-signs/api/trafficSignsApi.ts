import { trafficSignPathMaxPoints, type TrafficSignDto, type TrafficSignInput } from '@routetwin/shared';
import { httpClient, type HttpClient } from '../../../shared/api/HttpClient';
import { chunkPath, simplifyPath } from '../domain/routeSignPath';
import type { Coordinate } from '../../../shared/geo/types';

export class TrafficSignsApiClient {
  constructor(private readonly http: HttpClient) {}

  /** Mọi biển báo gần tuyến. Tuyến dài được rút gọn rồi chia đoạn để không vượt giới hạn của API. */
  async alongRoute(
    points: Coordinate[],
    accessToken: string,
    signal?: AbortSignal,
  ): Promise<TrafficSignDto[]> {
    const found = new Map<string, TrafficSignDto>();
    // Lần lượt từng đoạn để một tuyến dài không bắn hàng loạt request cùng lúc.
    for (const path of chunkPath(simplifyPath(points), trafficSignPathMaxPoints)) {
      const signs = await this.http.post<TrafficSignDto[]>(
        '/traffic-signs/along-route',
        { path },
        { accessToken, signal },
      );
      for (const sign of signs) found.set(sign.id, sign);
    }
    return [...found.values()];
  }

  create(input: TrafficSignInput, accessToken: string) {
    return this.http.post<TrafficSignDto>('/traffic-signs', input, { accessToken });
  }

  remove(id: string, accessToken: string) {
    return this.http.post<{ id: string }>(`/traffic-signs/${encodeURIComponent(id)}/delete`, undefined, {
      accessToken,
    });
  }

  /** Báo biển sai hoặc đã gỡ. */
  report(id: string, accessToken: string) {
    return this.http.post<{ id: string }>(`/traffic-signs/${encodeURIComponent(id)}/report`, undefined, {
      accessToken,
    });
  }
}

export const trafficSignsApi = new TrafficSignsApiClient(httpClient);
