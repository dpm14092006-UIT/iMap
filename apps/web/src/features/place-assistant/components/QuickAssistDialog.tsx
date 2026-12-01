import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { formatDistanceMeters, formatDurationMinutes } from '../../../shared/format/units';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { Button } from '../../../shared/ui/Button';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { stopCategoryLabels, type StopCategory } from '@routetwin/shared';
import type { TurnAround } from '../domain/turnAround';

type Props = {
  icon: IconName;
  /** Lớp màu nền + chữ của vòng biểu tượng (màu riêng theo loại địa điểm). */
  badgeClassName?: string;
  needLabel: string;
  /** Nội dung theo trạng thái: đang tìm, đã thấy, hoặc lỗi. */
  view:
    | { status: 'searching'; message?: string }
    | {
        status: 'found';
        name: string;
        meters: number;
        minutes: number | null;
        emergency: boolean;
        turnAround: TurnAround | null;
        comparedCount: number;
        comparisonComplete: boolean;
        /** Điểm đến của chuyến đang đi; có thì ghé xong sẽ đi tiếp tới đó. */
        resumeName: string | null;
      }
    | { status: 'error'; message: string }
    | { status: 'clarify'; question: string; suggestions: StopCategory[] };
  /** Câu người dùng đã gõ và ai đã hiểu nó (AI hay bộ lọc từ khóa). */
  typed?: { text: string; by?: 'ai' | 'rules' } | undefined;
  onPick?: (category: StopCategory) => void;
  onAccept: () => void;
  onRetry: () => void;
  onDismiss: () => void;
};

const bigButton = 'min-h-14 w-full rounded-2xl text-base font-bold';

/** Thông báo lớn phủ màn hình: chỉ có thông tin và hai lựa chọn, đọc được trong một cái liếc. */
export function QuickAssistDialog({
  icon,
  badgeClassName = 'bg-brand-600 text-white',
  needLabel,
  view,
  typed,
  onPick,
  onAccept,
  onRetry,
  onDismiss,
}: Props) {
  const { t, language } = useI18n();
  const dialog = useRef<HTMLDivElement>(null);

  // Giữ tiêu điểm trong hộp thoại, đóng xong trả về nút đã bấm.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previous?.focus?.();
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      onDismiss();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = dialog.current?.querySelectorAll<HTMLElement>('button');
    if (!buttons?.length) return;
    const first = buttons[0]!;
    const last = buttons[buttons.length - 1]!;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const actions = (primary: ReactNode, dismissLabel: string) => (
    <div className="mt-6 grid gap-3">
      {primary}
      <Button variant="secondary" onClick={onDismiss} className={bigButton}>
        {dismissLabel}
      </Button>
    </div>
  );

  return (
    <div className="absolute inset-0 z-[60] grid place-items-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-sm">
      <div
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="quick-assist-title"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="w-full max-w-sm rounded-3xl bg-surface p-6 text-center text-content shadow-2xl focus:outline-none"
      >
        <div className={`mx-auto grid h-16 w-16 place-items-center rounded-full ${badgeClassName}`}>
          <Icon name={icon} size={30} />
        </div>
        <p className="mt-3 text-sm font-semibold text-content-muted">{t(needLabel)}</p>
        {typed && (
          <p data-typed className="mt-1 text-xs text-content-subtle">
            “{typed.text}”
            {typed.by &&
              ` · ${typed.by === 'ai' ? t('AI hiểu là {label}', { label: t(needLabel) }) : t('bộ lọc từ khóa hiểu là {label}', { label: t(needLabel) })}`}
          </p>
        )}
        <div aria-live="assertive">
          {view.status === 'searching' ? (
            <h2 id="quick-assist-title" className="mt-4 text-xl font-bold">
              {t(view.message ?? 'Đang kiểm tra các điểm và đường đi quanh bạn…')}
            </h2>
          ) : view.status === 'clarify' ? (
            <h2 id="quick-assist-title" className="mt-4 text-lg font-bold">
              {t(view.question)}
            </h2>
          ) : view.status === 'error' ? (
            <h2 id="quick-assist-title" className="mt-4 text-lg font-bold">
              {t(view.message)}
            </h2>
          ) : (
            <h2 id="quick-assist-title">
              <span className="mt-3 block text-5xl font-extrabold tracking-tight text-brand-700 dark:text-indigo-300">
                {formatDistanceMeters(view.meters, language)}
              </span>
              <span className="mt-2 block text-sm font-medium text-content-muted">
                {view.minutes === null
                  ? t('đường thẳng, chưa tính được đường đi')
                  : t('theo đường đi, khoảng {duration}', {
                      duration: formatDurationMinutes(view.minutes, language),
                    })}
              </span>
              <span className="mt-3 block text-xl font-bold">{t(view.name)}</span>
              <span className="mt-4 block text-lg font-semibold">{t('Bạn có muốn đến đó ngay?')}</span>
            </h2>
          )}
        </div>
        {view.status === 'found' && view.resumeName && (
          <p className="mt-3 rounded-xl bg-surface-muted p-2 text-sm font-semibold text-content">
            {t('Ghé xong sẽ đi tiếp đến {name}.', { name: t(view.resumeName) })}
          </p>
        )}
        {view.status === 'found' && view.turnAround && (
          <div
            data-turn-around={view.turnAround.kind}
            className={`mt-4 rounded-2xl p-3 ${view.turnAround.kind === 'unknown' ? 'bg-surface-muted text-content-muted' : 'bg-amber-400 text-slate-950'}`}
          >
            {view.turnAround.kind === 'unknown' ? (
              <p className="text-xs font-semibold leading-5">
                {t(
                  'Chưa xác định được hướng bạn đang đi. Tuyến bắt đầu về hướng {direction}; nếu bạn đang đi ngược lại thì phải quay đầu.',
                  { direction: t(view.turnAround.startsToward) },
                )}
              </p>
            ) : (
              <>
                <p className="text-xl font-extrabold">
                  <span aria-hidden="true">↶ </span>
                  {view.turnAround.kind === 'now'
                    ? t('Bạn phải quay đầu')
                    : t('Phải quay đầu sau khoảng {distance}', {
                        distance: formatDistanceMeters(view.turnAround.meters, language),
                      })}
                </p>
                <p className="mt-1 text-xs font-semibold leading-5">
                  {view.turnAround.kind === 'now'
                    ? t(
                        'Điểm này ở hướng ngược lại. Chỉ quay đầu ở nơi được phép; nếu phải đi tiếp để tìm chỗ quay, quãng đường sẽ dài hơn số trên.',
                      )
                    : t('Chỉ quay đầu ở nơi được phép và theo biển báo.')}
                </p>
              </>
            )}
          </div>
        )}
        {view.status === 'found' && view.emergency && (
          <p className="mt-3 rounded-xl bg-amber-50 p-2 text-xs font-semibold text-amber-900 dark:bg-amber-400/10 dark:text-amber-100">
            {t('Trường hợp khẩn cấp, hãy gọi 115.')}
          </p>
        )}
        {view.status === 'found' ? (
          <>
            {actions(
              <Button onClick={onAccept} className={bigButton}>
                {view.minutes === null
                  ? t('Mở chỉ đường')
                  : view.resumeName
                    ? t('Ghé rồi đi tiếp')
                    : t('Đi ngay')}
              </Button>,
              t('Không'),
            )}
            <p className="mt-3 text-[11px] leading-4 text-content-subtle">
              {view.comparisonComplete
                ? t('Đã so quãng đường thật của {count} điểm.', { count: view.comparedCount })
                : t('Chưa so được hết các điểm xung quanh, có thể còn điểm gần hơn.')}{' '}
              {t('Dữ liệu VietMap, chưa xác minh giờ mở cửa.')}
            </p>
          </>
        ) : view.status === 'clarify' ? (
          <div className="mt-6 grid gap-3">
            {view.suggestions.map((category) => (
              <Button key={category} onClick={() => onPick?.(category)} className={bigButton}>
                {t(stopCategoryLabels[category])}
              </Button>
            ))}
            <Button variant="secondary" onClick={onDismiss} className={bigButton}>
              {t('Đóng')}
            </Button>
          </div>
        ) : view.status === 'error' ? (
          actions(
            <Button onClick={onRetry} className={bigButton}>
              {t('Thử lại')}
            </Button>,
            t('Đóng'),
          )
        ) : (
          actions(null, t('Hủy'))
        )}
      </div>
    </div>
  );
}
