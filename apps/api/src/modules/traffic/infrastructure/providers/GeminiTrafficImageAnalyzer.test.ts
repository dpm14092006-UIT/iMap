import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiTrafficImageAnalyzer } from './GeminiTrafficImageAnalyzer.js';

afterEach(() => vi.unstubAllGlobals());

describe('GeminiTrafficImageAnalyzer', () => {
  it('returns an advisory severity estimate with the incident suggestion', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          output_text: JSON.stringify({
            trafficRelated: true,
            incidentType: 'traffic_jam',
            summary: 'Xe xếp hàng dài trên đường.',
            evidence: ['Nhiều xe đứng sát nhau'],
            confidence: 'medium',
            severity: 'medium',
          }),
        }),
      ),
    );
    vi.stubGlobal('fetch', fetcher);

    const result = await new GeminiTrafficImageAnalyzer('test-key', 'test-model', true).analyze(
      Buffer.from([1, 2, 3]),
      'image/png',
      'incident',
    );

    expect(result).toMatchObject({ task: 'incident', incidentType: 'traffic_jam' });
    expect(result).toMatchObject({ severity: 'medium', canDetermineSpeed: false });
    const request = JSON.parse(String(fetcher.mock.calls[0]![1]?.body)) as {
      input: { text: string }[];
      response_format: { schema: { properties: Record<string, unknown> } };
    };
    expect(request.input[0]!.text).toContain('Khi phân vân giữa hai mức, chọn mức thấp hơn');
    expect(request.response_format.schema.properties).toHaveProperty('severity');
  });

  it('drops the severity estimate when the model is unsure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            output_text: JSON.stringify({
              trafficRelated: true,
              incidentType: 'traffic_jam',
              summary: 'Ảnh mờ.',
              evidence: [],
              confidence: 'low',
              severity: 'high',
            }),
          }),
        ),
      ),
    );
    await expect(
      new GeminiTrafficImageAnalyzer('test-key', 'test-model', true).analyze(
        Buffer.from([1]),
        'image/png',
        'incident',
      ),
    ).resolves.toMatchObject({ severity: 'unknown' });
  });
});
