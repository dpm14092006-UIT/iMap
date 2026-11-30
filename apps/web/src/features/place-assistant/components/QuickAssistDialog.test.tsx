// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../../shared/i18n/I18nProvider';
import { QuickAssistDialog } from './QuickAssistDialog';

afterEach(cleanup);

it('màn hình xác nhận chỉ có thông tin và hai lựa chọn; Escape là Không', () => {
  const onAccept = vi.fn();
  const onDismiss = vi.fn();
  render(
    <I18nProvider>
      <QuickAssistDialog
        icon="fuel"
        needLabel="Sắp hết xăng"
        view={{
          status: 'found',
          name: 'Trạm A',
          meters: 850,
          minutes: 3,
          emergency: false,
          turnAround: { kind: 'now' },
          comparedCount: 3,
          comparisonComplete: true,
          resumeName: null,
        }}
        onAccept={onAccept}
        onRetry={vi.fn()}
        onDismiss={onDismiss}
      />
    </I18nProvider>,
  );
  const dialog = screen.getByRole('alertdialog');
  expect(dialog.textContent).toContain('850 m');
  expect(dialog.textContent).toContain('Bạn phải quay đầu');
  expect(dialog.textContent).toContain('Bạn có muốn đến đó ngay?');
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Đi ngay', 'Không']);
  fireEvent.click(screen.getByRole('button', { name: 'Đi ngay' }));
  expect(onAccept).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(onDismiss).toHaveBeenCalledTimes(1);
});
