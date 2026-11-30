import { stopCategoryLabels, type StopCategory } from '@routetwin/shared';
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

/**
 * Nhu cầu đang xử lý. Gõ chữ thì lúc đầu chưa biết loại (`category` trống); sau khi AI hiểu xong,
 * `query` giữ câu đã gõ và `understoodBy` cho biết AI hay bộ lọc từ khóa đã hiểu.
 */
export type AssistNeed = {
  label: string;
  icon: IconName;
  category?: StopCategory;
  query?: string;
  understoodBy?: 'ai' | 'rules';
};

/** Nhu cầu cho một loại bất kỳ: dùng nút sẵn có nếu có, không thì tên loại địa điểm. */
export function needForCategory(category: StopCategory): QuickNeed {
  return (
    quickNeeds.find((need) => need.category === category) ?? {
      category,
      label: stopCategoryLabels[category],
      icon: 'pin',
    }
  );
}
