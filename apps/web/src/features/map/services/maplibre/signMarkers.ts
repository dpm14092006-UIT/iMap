import type { TrafficSignDto } from '@routetwin/shared';
import { translate, type Language } from '../../../../shared/i18n/translate';
import { speedLimitOf } from '../../../traffic-signs/domain/SignAheadDetector';
import { signCategoryLabels } from '../../../traffic-signs/domain/signCategories';
import { maplibregl, textElement, type GLMap } from './gl';
import { markerElement } from './markers';

/** Chữ trong biển: số km/h với biển tốc độ, còn lại là ký hiệu theo nhóm. */
export function signGlyph({ label, category }: Pick<TrafficSignDto, 'label' | 'category'>): string {
  const speed = speedLimitOf(label);
  if (speed !== null) return String(speed);
  return {
    prohibition: '✕',
    warning: '!',
    mandatory: '↑',
    information: 'i',
    supplementary: '≡',
    unknown: '?',
  }[category];
}

/** Biển báo dọc tuyến; bấm vào xem tên và nhóm biển. */
export class SignMarkers {
  private markers: maplibregl.Marker[] = [];
  private lastKey = '';

  constructor(private readonly map: GLMap) {}

  update(signs: readonly TrafficSignDto[], language: Language) {
    // Danh sách được tải lại định kỳ: không đổi thì giữ nguyên marker để popup đang mở không bị đóng.
    const key = `${language}|${signs.map((sign) => sign.id).join(',')}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.clear();
    for (const sign of signs) {
      const element = markerElement(`routetwin-sign-marker ${sign.category}`);
      element.append(textElement('span', signGlyph(sign)));
      const content = document.createElement('div');
      const category = textElement('p', translate(language, signCategoryLabels[sign.category]));
      category.className = 'mb-0 mt-1 text-xs text-slate-500 dark:text-slate-400';
      content.append(textElement('strong', sign.label), category);
      const marker = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat([sign.lng, sign.lat])
        .setPopup(new maplibregl.Popup({ offset: 16, maxWidth: '240px' }).setDOMContent(content))
        .addTo(this.map);
      // MapLibre tự đặt aria-label chung cho marker; thay bằng tên biển.
      element.setAttribute('aria-label', sign.label);
      this.markers.push(marker);
    }
  }

  destroy() {
    this.clear();
    this.lastKey = '';
  }

  private clear() {
    for (const marker of this.markers) marker.remove();
    this.markers = [];
  }
}
