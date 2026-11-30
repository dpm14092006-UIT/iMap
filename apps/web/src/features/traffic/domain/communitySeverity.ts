import type { IncidentSeverity } from '../types';

export type SeverityVotes = Record<IncidentSeverity, number>;

const levels: readonly IncidentSeverity[] = ['low', 'medium', 'high'];

/**
 * Mức chung của cộng đồng là TRUNG VỊ các phiếu (mỗi người một phiếu): một người chọn quá nặng hay quá
 * nhẹ không kéo được kết quả. Hai mức giữa khác nhau thì lấy mức thấp hơn để tránh phóng đại.
 * Chỉ có một người thì chưa có gì để đối chiếu: trả null, giữ mức người đó báo.
 */
export function communitySeverity(
  votes: SeverityVotes | undefined,
): { level: IncidentSeverity; voters: number } | null {
  if (!votes) return null;
  const voters = votes.low + votes.medium + votes.high;
  if (voters < 2) return null;
  const middle = Math.ceil(voters / 2);
  let counted = 0;
  const level = levels.find((item) => (counted += votes[item]) >= middle)!;
  return { level, voters };
}
