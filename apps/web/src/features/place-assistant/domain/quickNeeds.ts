import type { StopCategory } from '@routetwin/shared';
import type { IconName } from '../../../shared/ui/Icon';

/** Nút hỗ trợ nhanh: gọi theo nhu cầu của người đang đi đường, mỗi nút ứng với một loại địa điểm. */
export type QuickNeed = { category: StopCategory; label: string; icon: IconName };

export const quickNeeds: readonly QuickNeed[] = [
  { category: 'fuel', label: 'Sắp hết xăng', icon: 'fuel' },
  { category: 'toilets', label: 'Cần đi vệ sinh', icon: 'pin' },
  { category: 'restaurant', label: 'Đói bụng', icon: 'restaurant' },
  { category: 'cafe', label: 'Muốn uống nước', icon: 'cafe' },
  { category: 'atm', label: 'Cần rút tiền', icon: 'atm' },
  { category: 'pharmacy', label: 'Cần mua thuốc', icon: 'pharmacy' },
  { category: 'hospital', label: 'Cần đến bệnh viện', icon: 'warning' },
  { category: 'parking', label: 'Tìm chỗ đỗ xe', icon: 'car' },
];

/** Tìm gần trước; chỉ mở rộng khi không có gì, để mỗi lần bấm tốn ít lượt nhất. */
export const QUICK_SEARCH_RADII_METERS = [1000, 5000] as const;
