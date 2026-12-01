import { stopCategoryLabels, type StopCategory } from '@routetwin/shared';
import type { IconName } from '../../../shared/ui/Icon';

/** Nút hỗ trợ nhanh: gọi theo nhu cầu của người đang đi đường, mỗi nút ứng với một loại địa điểm. */
export type QuickNeed = { category: StopCategory; label: string; icon: IconName };

export const quickNeeds: readonly QuickNeed[] = [
  { category: 'fuel', label: 'Sắp hết xăng', icon: 'fuel' },
  { category: 'toilets', label: 'Cần đi vệ sinh', icon: 'toilet' },
  { category: 'restaurant', label: 'Đói bụng', icon: 'restaurant' },
  { category: 'cafe', label: 'Muốn uống nước', icon: 'cafe' },
  { category: 'atm', label: 'Cần rút tiền', icon: 'atm' },
  { category: 'pharmacy', label: 'Cần mua thuốc', icon: 'pharmacy' },
  { category: 'hospital', label: 'Cần đến bệnh viện', icon: 'hospital' },
  { category: 'parking', label: 'Tìm chỗ đỗ xe', icon: 'parking' },
];

/** Màu nhận diện của từng loại: `icon` cho ký hiệu, `badge` cho nền tròn trên hộp thông báo lớn. */
export type NeedTone = { icon: string; badge: string };

const tones: Partial<Record<StopCategory, NeedTone>> = {
  fuel: { icon: 'text-amber-500 dark:text-amber-400', badge: 'bg-amber-500 text-white' },
  toilets: { icon: 'text-sky-600 dark:text-sky-400', badge: 'bg-sky-600 text-white' },
  restaurant: { icon: 'text-orange-600 dark:text-orange-400', badge: 'bg-orange-600 text-white' },
  cafe: { icon: 'text-yellow-800 dark:text-yellow-600', badge: 'bg-yellow-800 text-white' },
  atm: { icon: 'text-violet-600 dark:text-violet-400', badge: 'bg-violet-600 text-white' },
  pharmacy: { icon: 'text-emerald-600 dark:text-emerald-400', badge: 'bg-emerald-600 text-white' },
  hospital: { icon: 'text-red-600 dark:text-red-400', badge: 'bg-red-600 text-white' },
  parking: { icon: 'text-blue-600 dark:text-blue-400', badge: 'bg-blue-600 text-white' },
};
const defaultTone: NeedTone = {
  icon: 'text-brand-600 dark:text-indigo-300',
  badge: 'bg-brand-600 text-white',
};

/** Màu của một loại; loại chưa có màu riêng (hoặc chưa biết loại) dùng màu thương hiệu. */
export function needTone(category: StopCategory | undefined): NeedTone {
  return (category && tones[category]) || defaultTone;
}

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
