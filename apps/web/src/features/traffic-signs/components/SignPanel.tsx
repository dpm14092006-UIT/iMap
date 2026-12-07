import type { TrafficSignCategory, TrafficSignDto } from '@routetwin/shared';
import { trafficSignCategories } from '@routetwin/shared';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { Button } from '../../../shared/ui/Button';
import { Icon } from '../../../shared/ui/Icon';
import { Input, Select } from '../../../shared/ui/Input';
import { trafficApi } from '../../traffic/api/trafficApi';
import { PhotoPicker } from '../../traffic/components/PhotoPicker';
import { photoError } from '../../traffic/domain/photoValidation';
import { trafficSignsApi } from '../api/trafficSignsApi';
import { commonSigns, signCategoryLabels } from '../domain/signCategories';
import type { SignOnRoute } from '../domain/SignAheadDetector';

export type SignPanelProps = {
  selectedPoint: { lat: number; lng: number } | null;
  /** Hướng đang đi theo GPS khi dẫn đường; cho phép ghi biển chỉ áp dụng chiều này. */
  headingDegrees: number | null;
  accessToken: string | null;
  hasRoute: boolean;
  routeSigns: SignOnRoute[];
  loading: boolean;
  failed: boolean;
  onSignIn: () => void;
  onChanged: () => void;
};

/** Đóng góp biển báo (ảnh chỉ để AI đọc giúp tên biển) và xem biển trên tuyến hiện tại. */
export function SignPanel(props: SignPanelProps) {
  const { selectedPoint, headingDegrees, accessToken } = props;
  const { t } = useI18n();
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<TrafficSignCategory>('unknown');
  const [oneWay, setOneWay] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState<TrafficSignDto | null>(null);
  /** Biển đang chờ bấm lần hai để báo sai, tránh chạm nhầm khi đang đi. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const [listNotice, setListNotice] = useState('');
  const analysis = useRef<AbortController | null>(null);
  useEffect(() => () => analysis.current?.abort(), []);

  if (!accessToken)
    return (
      <div className="rounded-xl border border-line bg-surface-muted p-3">
        <p className="text-[12px] leading-5 text-content-muted">
          {t('Đăng nhập để thêm biển báo, xem biển dọc tuyến và được nhắc trước khi tới nơi.')}
        </p>
        <Button
          type="button"
          onClick={props.onSignIn}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 text-xs font-bold"
        >
          <Icon name="user" size={16} />
          {t('Đăng nhập')}
        </Button>
      </div>
    );

  const fail = (cause: unknown, fallback: string) =>
    setError(cause instanceof Error ? cause.message : fallback);

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    const problem = photoError(file);
    setError(problem ?? '');
    if (problem) return;
    analysis.current?.abort();
    setReading(false);
    setPhoto(file);
  };

  const readPhoto = async () => {
    if (!photo) return;
    if (!accessToken) return;
    const controller = new AbortController();
    analysis.current = controller;
    setReading(true);
    setError('');
    setMessage('');
    try {
      const result = await trafficApi.analyzeImage(photo, 'traffic_sign', accessToken, controller.signal);
      if (controller.signal.aborted || result.task !== 'traffic_sign') return;
      if (!result.trafficSign) {
        setError('Chưa nhận diện được biển báo rõ ràng');
        return;
      }
      setLabel(result.label);
      setCategory(result.category);
      setMessage('AI đã điền tên biển. Hãy kiểm tra lại trước khi lưu.');
    } catch (cause) {
      if (!controller.signal.aborted) fail(cause, 'Không phân tích được ảnh.');
    } finally {
      if (!controller.signal.aborted) setReading(false);
    }
  };

  const save = async () => {
    if (!accessToken || !selectedPoint) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const sign = await trafficSignsApi.create(
        {
          label: label.trim(),
          category,
          lat: selectedPoint.lat,
          lng: selectedPoint.lng,
          ...(oneWay && headingDegrees !== null
            ? { headingDeg: ((Math.round(headingDegrees) % 360) + 360) % 360 }
            : {}),
        },
        accessToken,
      );
      setSaved(sign);
      setLabel('');
      setCategory('unknown');
      setPhoto(null);
      setMessage('Đã lưu biển báo. Người đi qua đoạn này sẽ được nhắc.');
      props.onChanged();
    } catch (cause) {
      fail(cause, 'Không lưu được biển báo.');
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    if (!saved || !accessToken) return;
    setBusy(true);
    setError('');
    try {
      await trafficSignsApi.remove(saved.id, accessToken);
      setSaved(null);
      setMessage('Đã xóa biển vừa lưu.');
      props.onChanged();
    } catch (cause) {
      fail(cause, 'Không xóa được biển báo.');
    } finally {
      setBusy(false);
    }
  };

  const report = async (id: string) => {
    if (confirming !== id) {
      setConfirming(id);
      return;
    }
    setConfirming(null);
    setBusy(true);
    setListNotice('');
    try {
      await trafficSignsApi.report(id, accessToken);
      setListNotice('Cảm ơn bạn. Biển này sẽ không còn nhắc bạn nữa.');
      props.onChanged();
    } catch (cause) {
      setListNotice(cause instanceof Error ? cause.message : 'Không gửi được báo cáo biển báo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="mb-3 rounded-xl border border-line bg-surface-muted p-3 text-[11px] leading-4 text-content-muted">
        {selectedPoint
          ? t('Vị trí biển: {lat}, {lng}. Chạm bản đồ để đổi.', {
              lat: selectedPoint.lat.toFixed(5),
              lng: selectedPoint.lng.toFixed(5),
            })
          : t('Chạm vào bản đồ đúng chỗ đặt biển báo.')}
      </p>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        {(['camera', 'upload'] as const).map((icon) => (
          <PhotoPicker
            key={icon}
            label={icon === 'camera' ? t('Chụp ảnh') : t('Chọn ảnh')}
            icon={icon}
            capture={icon === 'camera'}
            disabled={reading || busy}
            onPick={pickPhoto}
            className="min-h-11 bg-surface-raised text-content"
          />
        ))}
        {photo && (
          <Button
            type="button"
            variant="secondary"
            disabled={reading || busy}
            onClick={() => void readPhoto()}
            className="min-h-11 text-[11px]"
          >
            {reading ? t('Đang nhận diện…') : t('AI đọc biển từ ảnh')}
          </Button>
        )}
      </div>
      <p className="mb-3 text-[11px] leading-4 text-content-subtle">
        {photo ? `${photo.name} · ` : ''}
        {t(
          'Ảnh chỉ được gửi đến Google Gemini khi bạn bấm nút AI và không được lưu lại. Tránh ảnh có khuôn mặt hoặc biển số.',
        )}
      </p>

      <label className="mb-2 block text-[11px] font-semibold text-content-muted">
        {t('Tên biển báo')}
        <Input
          value={label}
          maxLength={120}
          onChange={(event) => setLabel(event.target.value)}
          placeholder={t('Ví dụ: Cấm đỗ xe')}
          className="mt-1.5 w-full text-sm"
        />
      </label>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {commonSigns.map((item) => (
          <button
            key={item.label}
            type="button"
            aria-pressed={label === item.label}
            onClick={() => {
              setLabel(item.label);
              setCategory(item.category);
            }}
            className="min-h-9 rounded-full border border-line bg-surface px-3 text-[11px] font-semibold text-content-muted aria-pressed:border-brand-400 aria-pressed:text-brand-700 dark:aria-pressed:text-indigo-300"
          >
            {t(item.label)}
          </button>
        ))}
      </div>
      <label className="mb-3 block text-[11px] font-semibold text-content-muted">
        {t('Nhóm biển')}
        <Select
          value={category}
          onChange={(event) => setCategory(event.target.value as TrafficSignCategory)}
          className="mt-1.5 w-full text-sm"
        >
          {trafficSignCategories.map((item) => (
            <option key={item} value={item}>
              {t(signCategoryLabels[item])}
            </option>
          ))}
        </Select>
      </label>
      {headingDegrees !== null && (
        <label className="mb-3 flex min-h-11 items-center gap-2 text-[12px] text-content-muted">
          <input type="checkbox" checked={oneWay} onChange={(event) => setOneWay(event.target.checked)} />
          {t('Biển chỉ áp dụng cho chiều tôi đang đi')}
        </label>
      )}

      <Button
        type="button"
        disabled={busy || reading || !selectedPoint || label.trim().length < 2}
        onClick={() => void save()}
        className="flex h-11 w-full items-center justify-center gap-2 text-xs font-bold"
      >
        <Icon name="send" size={16} />
        {busy ? t('Đang lưu…') : t('Lưu biển báo')}
      </Button>
      {message && (
        <p className="mt-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300" role="status">
          {t(message)}
        </p>
      )}
      {saved && (
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => void undo()}
          className="mt-2 min-h-11 w-full text-[11px]"
        >
          {t('Hoàn tác biển “{sign}”', { sign: saved.label })}
        </Button>
      )}
      {error && (
        <p className="mt-2 text-[11px] text-red-700 dark:text-red-300" role="alert">
          {t(error)}
        </p>
      )}

      <h3 className="mb-1.5 mt-4 text-[12px] font-bold text-content">{t('Biển báo trên tuyến hiện tại')}</h3>
      {listNotice && (
        <p className="mb-1.5 text-[11px] font-medium text-content-muted" role="status">
          {t(listNotice)}
        </p>
      )}
      {!props.hasRoute ? (
        <p className="text-[11px] text-content-subtle">{t('Chọn một tuyến để xem biển báo dọc đường.')}</p>
      ) : props.failed ? (
        <p className="text-[11px] text-red-700 dark:text-red-300">
          {t('Chưa tải được dữ liệu biển báo lúc này')}
        </p>
      ) : props.loading ? (
        <p className="text-[11px] text-content-subtle">{t('Đang tải…')}</p>
      ) : props.routeSigns.length === 0 ? (
        <p className="text-[11px] text-content-subtle">{t('Chưa ai thêm biển báo trên tuyến này.')}</p>
      ) : (
        <ul className="space-y-1.5">
          {props.routeSigns.map(({ sign, progressMeters }) => (
            <li key={sign.id} className="rounded-lg border border-line bg-surface p-2.5">
              <p className="text-[12px] font-semibold text-content">{sign.label}</p>
              <p className="text-[11px] text-content-subtle">
                {t('{category} · cách điểm xuất phát {km} km', {
                  category: t(signCategoryLabels[sign.category]),
                  km: (progressMeters / 1000).toFixed(1),
                })}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void report(sign.id)}
                className="mt-1 min-h-11 rounded-lg text-[11px] font-semibold text-red-700 underline underline-offset-4 disabled:opacity-50 dark:text-red-300"
              >
                {confirming === sign.id ? t('Bấm lần nữa để báo') : t('Biển sai hoặc đã gỡ')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
