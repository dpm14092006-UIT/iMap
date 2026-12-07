import { iconTone } from '../../../shared/ui/iconTone';
import { useState, type FormEvent } from 'react';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { Icon } from '../../../shared/ui/Icon';
import { Popover } from '../../../shared/ui/Popover';
import { needTone, quickNeeds, type QuickNeed } from '../domain/quickNeeds';

/** Nút tròn nhỏ ở góc bản đồ: bấm mở danh sách nhu cầu, chọn một cái là tìm ngay. */
export function QuickHelpButton({
  onSelect,
  onAsk,
}: {
  onSelect: (need: QuickNeed) => void;
  /** Câu người dùng tự gõ: Gemini hiểu thành loại địa điểm. */
  onAsk: (text: string) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const ask = (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    if (value.length < 2) return;
    setOpen(false);
    setText('');
    onAsk(value);
  };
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
          className={`grid h-12 w-12 place-items-center rounded-full shadow-glass ring-1 ring-black/5 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 active:scale-95 dark:shadow-glass-dark dark:ring-white/10 dark:focus-visible:ring-indigo-400/40 bg-surface hover:bg-surface-muted`}
        >
          <Icon
            name={open ? 'close' : 'lifebuoy'}
            size={22}
            className={iconTone(open ? 'close' : 'lifebuoy')}
          />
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
            <Icon
              name={need.icon}
              size={22}
              strokeWidth={2.2}
              className={`shrink-0 ${needTone(need.category).icon}`}
            />
            {t(need.label)}
          </button>
        ))}
      </div>
      <form onSubmit={ask} className="mt-2 flex gap-1.5">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={120}
          enterKeyHint="search"
          aria-label={t('Hoặc gõ nhu cầu khác')}
          placeholder={t('Hoặc gõ: đau đầu, mệt muốn nghỉ…')}
          className="ui-field min-h-11 min-w-0 flex-1 text-[12px]"
        />
        <button
          type="submit"
          aria-label={t('Hỏi AI')}
          disabled={text.trim().length < 2}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-600 text-white transition hover:bg-brand-700 disabled:bg-slate-300 dark:disabled:bg-slate-700"
        >
          <Icon name="sparkles" size={18} />
        </button>
      </form>
      <p className="mt-1.5 px-1 text-[11px] leading-4 text-content-subtle">
        {t('Câu gõ được gửi đến Google Gemini để hiểu nhu cầu; vị trí của bạn không gửi kèm.')}
      </p>
    </Popover>
  );
}
