// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../../shared/i18n/I18nProvider';
import { trafficSignsApi } from '../api/trafficSignsApi';
import { SignPanel } from './SignPanel';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('reports a wrong sign only after a second tap, then reloads the list', async () => {
  const report = vi.spyOn(trafficSignsApi, 'report').mockResolvedValue({ id: 'sign-1' });
  const onChanged = vi.fn();
  render(
    <I18nProvider>
      <SignPanel
        selectedPoint={null}
        headingDegrees={null}
        accessToken="token"
        hasRoute
        loading={false}
        failed={false}
        onSignIn={vi.fn()}
        onChanged={onChanged}
        routeSigns={[
          {
            progressMeters: 1200,
            sign: {
              id: 'sign-1',
              label: 'Cấm đỗ xe',
              category: 'prohibition',
              lat: 10.7,
              lng: 106.7,
              createdAt: '2026-12-01T00:00:00Z',
            },
          },
        ]}
      />
    </I18nProvider>,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Biển sai hoặc đã gỡ' }));
  expect(report).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Bấm lần nữa để báo' }));
  expect(report).toHaveBeenCalledWith('sign-1', 'token');
  await screen.findByText('Cảm ơn bạn. Biển này sẽ không còn nhắc bạn nữa.');
  expect(onChanged).toHaveBeenCalled();
});
