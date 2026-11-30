import type { PositionFix, PositionSource } from '../domain/position/PositionSource';
import { BrowserGpsSource } from './BrowserGpsSource';

const SAMPLE_MS = 3000;

/**
 * Theo dõi GPS vài giây để biết đang đi hướng nào (một lần đo đơn lẻ thường không có hướng).
 * Không bao giờ reject: không đo được thì trả mảng rỗng.
 */
export function sampleMotion(
  signal: AbortSignal,
  source: PositionSource = new BrowserGpsSource(),
): Promise<PositionFix[]> {
  return new Promise((resolve) => {
    const fixes: PositionFix[] = [];
    if (signal.aborted) {
      resolve(fixes);
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      source.stop();
      resolve(fixes);
    };
    const timer = setTimeout(finish, SAMPLE_MS);
    signal.addEventListener('abort', finish);
    source.start(
      (fix) => {
        fixes.push(fix);
      },
      () => {},
    );
  });
}
