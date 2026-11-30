import { useState } from 'react';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { Icon } from '../../../shared/ui/Icon';
import { Popover } from '../../../shared/ui/Popover';
import { quickNeeds, type QuickNeed } from '../domain/quickNeeds';

/** Nút tròn nhỏ ở góc bản đồ: bấm mở danh sách nhu cầu, chọn một cái là tìm ngay. */
export function QuickHelpButton({ onSelect }: { onSelect: (need: QuickNeed) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      label="Hỗ trợ nhanh"
      panelClassName="bottom-0 right-full mr-2 w-[min(320px,calc(100vw-88px))] !p-2"
      trigger={
        <button
          type="button"
          aria-label={t('Hỗ trợ nhanh')}
          aria-expanded={open}
          aria-haspopup="dialog"
          title={t('Hỗ trợ nhanh')}
          onClick={() => setOpen((current) => !current)}
          className={`grid h-12 w-12 place-items-center rounded-full shadow-glass ring-1 ring-black/5 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 active:scale-95 dark:shadow-glass-dark dark:ring-white/10 dark:focus-visible:ring-indigo-400/40 ${open ? 'bg-brand-700 text-white' : 'bg-brand-600 text-white hover:bg-brand-700'}`}
        >
          <Icon name={open ? 'close' : 'ev'} size={22} />
        </button>
      }
    >
      <p className="px-1 pb-2 text-[12px] font-bold text-content">{t('Bạn cần gì?')}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {quickNeeds.map((need) => (
          <button
            key={need.category}
            type="button"
            onClick={() => {
              setOpen(false);
              onSelect(need);
            }}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-muted px-2 text-left text-[12px] font-semibold leading-4 text-content transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 active:scale-95 dark:hover:bg-white/10 dark:focus-visible:ring-indigo-400/40"
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
              <Icon name={need.icon} size={15} />
            </span>
            {t(need.label)}
          </button>
        ))}
      </div>
    </Popover>
  );
}
