import { useI18n } from '../../../shared/i18n/I18nProvider';
import { Icon } from '../../../shared/ui/Icon';
import { quickNeeds, type QuickNeed } from '../domain/quickNeeds';

/** Hàng nút hỗ trợ nhanh ghim trên bản đồ: một chạm là tìm, không cần gõ. */
export function QuickNeedChips({ onSelect }: { onSelect: (need: QuickNeed) => void }) {
  const { t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t('Hỗ trợ nhanh')}
      className="no-scrollbar flex gap-2 overflow-x-auto py-1 pr-6 max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)] md:flex-wrap md:justify-center md:overflow-visible md:pr-0"
    >
      {quickNeeds.map((need) => (
        <button
          key={need.category}
          type="button"
          onClick={() => onSelect(need)}
          className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-surface pl-2 pr-4 text-[13px] font-semibold text-content shadow-md transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 active:scale-95 dark:focus-visible:ring-indigo-400/40"
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-white">
            <Icon name={need.icon} size={15} />
          </span>
          {t(need.label)}
        </button>
      ))}
    </div>
  );
}
