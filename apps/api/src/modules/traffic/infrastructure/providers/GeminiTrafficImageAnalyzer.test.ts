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

  const signReply = () =>
    new Response(
      JSON.stringify({
        output_text: JSON.stringify({
          trafficSign: true,
          category: 'prohibition',
          label: 'Tốc độ tối đa',
          visibleText: '50',
          confidence: 'high',
        }),
      }),
    );
  const modelsCalled = (fetcher: ReturnType<typeof vi.fn>) =>
    fetcher.mock.calls.map((call) => (JSON.parse(String(call[1]?.body)) as { model: string }).model);

  it('retries once with the faster fallback model when the main model fails or times out', async () => {
    const overloaded = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(signReply());
    vi.stubGlobal('fetch', overloaded);
    await expect(
      new GeminiTrafficImageAnalyzer('k', 'slow-model', true, 'fast-model').analyze(
        Buffer.from([1]),
        'image/png',
        'traffic_sign',
      ),
    ).resolves.toMatchObject({ label: 'Tốc độ tối đa' });
    expect(modelsCalled(overloaded)).toEqual(['slow-model', 'fast-model']);

    const slow = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('timed out'), { name: 'TimeoutError' }))
      .mockResolvedValueOnce(signReply());
    vi.stubGlobal('fetch', slow);
    await expect(
      new GeminiTrafficImageAnalyzer('k', 'slow-model', true, 'fast-model').analyze(
        Buffer.from([1]),
        'image/png',
        'traffic_sign',
      ),
    ).resolves.toMatchObject({ visibleText: '50' });
    expect(modelsCalled(slow)).toEqual(['slow-model', 'fast-model']);
  });

  it('does not retry a bad key, and makes one call when the model is already the fallback', async () => {
    const denied = vi.fn().mockResolvedValue(new Response('{}', { status: 403 }));
    vi.stubGlobal('fetch', denied);
    await expect(
      new GeminiTrafficImageAnalyzer('k', 'slow-model', true, 'fast-model').analyze(
        Buffer.from([1]),
        'image/png',
        'traffic_sign',
      ),
    ).rejects.toMatchObject({ code: 'GEMINI_CONFIGURATION_ERROR' });
    expect(denied).toHaveBeenCalledTimes(1);

    const timeout = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
    vi.stubGlobal('fetch', timeout);
    await expect(
      new GeminiTrafficImageAnalyzer('k', 'fast-model', true, 'fast-model').analyze(
        Buffer.from([1]),
        'image/png',
        'traffic_sign',
      ),
    ).rejects.toMatchObject({ code: 'GEMINI_TIMEOUT' });
    expect(timeout).toHaveBeenCalledTimes(1);
  });
});
