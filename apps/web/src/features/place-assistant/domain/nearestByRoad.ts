/** Số lần gọi chỉ đường (tính phí) tối đa cho một lần bấm nút nhanh. */
export const MAX_ROUTE_CHECKS = 6;
const BATCH_SIZE = 3;

export type Candidate<P> = { place: P; distanceMeters: number };
export type Checked<P, R> = Candidate<P> & { route: R | null; roadMeters: number | null };

/**
 * Tìm điểm gần nhất theo ĐƯỜNG ĐI. Điểm gần nhất theo đường thẳng có thể ở bên kia sông, sau dải
 * phân cách hay trong hẻm cụt. Đường đi không bao giờ ngắn hơn đường thẳng, nên khi điểm tiếp theo
 * đã xa (đường thẳng) hơn đường đi tốt nhất thì không cần kiểm tra nữa.
 *
 * `candidates` phải xếp theo đường thẳng tăng dần. `checked` được dùng chung giữa các lượt tìm
 * (mở rộng bán kính) để không tính lại một điểm.
 */
export async function checkNearestByRoad<P extends { id: string }, R>(
  candidates: readonly Candidate<P>[],
  checked: Map<string, Checked<P, R>>,
  measure: (place: P) => Promise<{ route: R; roadMeters: number } | null>,
  signal: AbortSignal,
): Promise<void> {
  while (!signal.aborted && checked.size < MAX_ROUTE_CHECKS) {
    const best = bestByRoad(checked)?.roadMeters ?? Infinity;
    // Chưa có tuyến nào mà cả loạt đầu đều lỗi: dịch vụ chỉ đường đang hỏng, đừng gọi tiếp.
    if (best === Infinity && checked.size >= BATCH_SIZE) return;
    const batch = candidates
      .filter((item) => !checked.has(item.place.id) && item.distanceMeters < best)
      .slice(0, Math.min(BATCH_SIZE, MAX_ROUTE_CHECKS - checked.size));
    if (!batch.length) return;
    await Promise.all(
      batch.map(async (item) => {
        const measured = await measure(item.place);
        checked.set(item.place.id, {
          ...item,
          route: measured?.route ?? null,
          roadMeters: measured?.roadMeters ?? null,
        });
      }),
    );
  }
}

export function bestByRoad<P, R>(checked: Map<string, Checked<P, R>>): Checked<P, R> | undefined {
  return [...checked.values()]
    .filter((item) => item.roadMeters !== null)
    .sort((a, b) => a.roadMeters! - b.roadMeters!)[0];
}

/**
 * Đã chắc không còn điểm nào trong danh sách gần hơn chưa? `listTruncated`: danh sách bị cắt bớt,
 * nên còn điểm chưa thấy, xa ít nhất bằng điểm cuối.
 */
export function isComparisonComplete<P extends { id: string }, R>(
  candidates: readonly Candidate<P>[],
  checked: Map<string, Checked<P, R>>,
  listTruncated: boolean,
): boolean {
  const best = bestByRoad(checked)?.roadMeters;
  if (best === undefined || best === null) return false;
  const unverified = candidates.some(
    (item) => item.distanceMeters < best && checked.get(item.place.id)?.roadMeters == null,
  );
  return !unverified && !(listTruncated && (candidates.at(-1)?.distanceMeters ?? Infinity) < best);
}
