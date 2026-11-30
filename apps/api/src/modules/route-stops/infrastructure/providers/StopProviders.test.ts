import { generateText } from 'ai';
import type * as Ai from 'ai';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OverpassStopPlaceProvider } from './OverpassStopPlaceProvider.js';
import { AiStopIntentParser } from './AiStopIntentParser.js';
vi.mock('ai', async (importOriginal) => ({
  ...(await importOriginal<typeof Ai>()),
  generateText: vi.fn(),
}));
const bounds = { south: 10.7, west: 106.7, north: 10.8, east: 106.8 };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(generateText).mockReset();
});
describe('Overpass adapter', () => {
  it('maps nodes/way centers, removes private entries, keeps source and unknown opening hours', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          elements: [
            { type: 'node', id: 1, lat: 10.71, lon: 106.71, tags: { amenity: 'fuel', name: 'Trạm A' } },
            {
              type: 'way',
              id: 2,
              center: { lat: 10.72, lon: 106.72 },
              tags: { amenity: 'fuel', brand: 'Brand B', opening_hours: '24/7' },
            },
            { type: 'node', id: 3, lat: 10.73, lon: 106.73, tags: { amenity: 'fuel', access: 'private' } },
          ],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetcher);
    const provider = new OverpassStopPlaceProvider();
    const places = await provider.search('fuel', bounds);
    expect(places).toHaveLength(2);
    expect(places[0]).toMatchObject({ id: 'osm-node-1', name: 'Trạm A', openingHours: null });
    expect(places[1]!.osmUrl).toBe('https://www.openstreetmap.org/way/2');
    expect(decodeURIComponent(String(fetcher.mock.calls[0]![1].body))).toContain('"amenity"="fuel"');
    await provider.search('fuel', bounds);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('deduplicates simultaneous identical requests', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{"elements":[]}'));
    vi.stubGlobal('fetch', fetcher);
    const provider = new OverpassStopPlaceProvider();
    await Promise.all([provider.search('cafe', bounds), provider.search('cafe', bounds)]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('rejects partial responses rather than asserting no POIs exist', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"remark":"timeout","elements":[]}')));
    await expect(new OverpassStopPlaceProvider().search('fuel', bounds)).rejects.toMatchObject({
      code: 'STOP_PLACES_UNAVAILABLE',
    });
  });
});
describe('AI intent adapter', () => {
  const configured = { provider: 'gemini' as const, model: 'test-model', apiKey: 'test-key' };
  it('does not make an AI request when not configured and identifies the rules source', async () => {
    expect(await new AiStopIntentParser({ provider: 'gemini' }).parse('Tìm ATM')).toMatchObject({
      source: 'rules',
      intent: { category: 'atm' },
    });
    expect(generateText).not.toHaveBeenCalled();
  });
  it('validates structured Gemini output and sends only the query', async () => {
    vi.mocked(generateText).mockResolvedValue({
      output: {
        category: 'fuel',
        maxExtraDistanceMeters: 1000,
        maxExtraDurationSeconds: null,
        unsupportedRequirements: [],
      },
    } as never);
    expect(
      await new AiStopIntentParser(configured).parse('Cần đổ nhiên liệu, vòng thêm tối đa một cây số'),
    ).toMatchObject({ source: 'ai', intent: { category: 'fuel', maxExtraDistanceMeters: 1000 } });
    const request = vi.mocked(generateText).mock.calls[0]![0];
    expect(JSON.parse(request.prompt as string)).toEqual({
      previousRequests: [],
      request: 'Cần đổ nhiên liệu, vòng thêm tối đa một cây số',
    });
    expect(request.maxRetries).toBe(0);
  });
  it('falls back on invalid output or quota without paid retry', async () => {
    for (const arrange of [
      () => vi.mocked(generateText).mockResolvedValue({ output: { category: 'not-a-category' } } as never),
      () => vi.mocked(generateText).mockRejectedValue(new Error('429')),
    ]) {
      vi.mocked(generateText).mockReset();
      arrange();
      const result = await new AiStopIntentParser(configured).parse('Tìm trạm xăng');
      expect(result.source).toBe('rules');
      expect(result.source === 'rules' ? result.warning : '').toContain('hết lượt');
      expect(generateText).toHaveBeenCalledTimes(1);
    }
  });
});
