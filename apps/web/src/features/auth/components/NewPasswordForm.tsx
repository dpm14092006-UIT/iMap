import { useId, useState, type FormEvent } from 'react';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { useAuth } from '../context/AuthProvider';
import { authErrorMessage } from '../domain/authErrors';

/** Hiện sau khi người dùng mở link đặt lại mật khẩu trong email. */
export function NewPasswordForm() {
  const { t } = useI18n();
  const { updatePassword } = useAuth();
  const id = useId();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await updatePassword(password);
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} aria-busy={busy} className="space-y-4">
      <div>
        <label htmlFor={id} className="text-sm font-semibold text-content">
          {t('Mật khẩu mới')}
        </label>
        <input
          id={id}
          type="password"
          name="password"
          autoComplete="new-password"
          minLength={8}
          required
          disabled={busy}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-2 h-12 w-full rounded-xl border border-slate-500 bg-surface px-3.5 text-base text-content outline-none focus:border-focus focus:ring-4 focus:ring-focus/20"
        />
      </div>
      {error && (
        <p
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300"
          role="alert"
        >
          {t(error)}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="min-h-12 w-full rounded-xl bg-primary px-4 text-base font-semibold text-on-primary hover:bg-primary-hover disabled:cursor-wait"
      >
        {busy ? t('Đang xử lý…') : t('Đặt mật khẩu mới')}
      </button>
    </form>
  );
}
