import type { TrafficSignCategory } from '@routetwin/shared';

export const signCategoryLabels: Record<TrafficSignCategory, string> = {
  prohibition: 'Biển cấm',
  warning: 'Biển cảnh báo',
  mandatory: 'Biển hiệu lệnh',
  information: 'Biển chỉ dẫn',
  supplementary: 'Biển phụ',
  unknown: 'Biển khác',
};

/** Biển hay gặp, chạm một lần là điền xong tên và nhóm. */
export const commonSigns: { label: string; category: TrafficSignCategory }[] = [
  { label: 'Cấm đỗ xe', category: 'prohibition' },
  { label: 'Cấm rẽ trái', category: 'prohibition' },
  { label: 'Đường một chiều', category: 'information' },
  { label: 'Giới hạn tốc độ 40 km/h', category: 'prohibition' },
  { label: 'Trường học, chú ý trẻ em', category: 'warning' },
  { label: 'Đường trơn trượt', category: 'warning' },
];
