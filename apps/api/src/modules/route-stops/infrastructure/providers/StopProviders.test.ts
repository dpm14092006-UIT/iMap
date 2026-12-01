import { generateText } from 'ai';
import type * as Ai from 'ai';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiStopIntentParser } from './AiStopIntentParser.js';
vi.mock('ai', async (importOriginal) => ({
  ...(await importOriginal<typeof Ai>()),
  generateText: vi.fn(),
}));
afterEach(() => {
  vi.mocked(generateText).mockReset();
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
