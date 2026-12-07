import { useI18n } from '../../../shared/i18n/I18nProvider';
import { Icon } from '../../../shared/ui/Icon';
import { signCategoryLabels } from '../domain/signCategories';
import type { SignAlert } from '../hooks/useSignAlerts';

type Props = {
  alert: SignAlert;
  onClose: () => void;
  /** Banner dẫn đường đang ở trên cùng (khi mở panel) thì nằm ngay dưới nó. */
  belowNavigationBanner: boolean;
};

export function SignAlertBanner({ alert, onClose, belowNavigationBanner }: Props) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      // Đặt ở nửa trên: phía dưới là bảng dẫn đường, đặt ở đó sẽ bị che mất.
      style={belowNavigationBanner ? { top: 'var(--sheet-top-inset)' } : undefined}
      className="sign-alert absolute left-1/2 top-[76px] z-[90] flex w-[min(440px,calc(100%-24px))] -translate-x-1/2 items-start gap-3 rounded-2xl border-2 border-amber-400 bg-surface p-3 shadow-float max-md:top-[136px]"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
        <Icon name="warning" size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold text-content-subtle">
          {t('{category} · còn khoảng {meters} m', {
            category: t(signCategoryLabels[alert.sign.category]),
            meters: Math.max(10, Math.round(alert.distanceAheadMeters / 10) * 10),
          })}
        </p>
        <p className="mt-0.5 text-sm font-bold text-content">
          {t('Đoạn đường phía trước có biển báo “{sign}”.', { sign: alert.sign.label })}
        </p>
      </div>
      <button
        type="button"
        aria-label={t('Đóng')}
        onClick={onClose}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-content-subtle hover:bg-surface-muted"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
