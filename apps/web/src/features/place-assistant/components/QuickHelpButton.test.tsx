// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../../shared/i18n/I18nProvider';
import { QuickHelpButton } from './QuickHelpButton';

afterEach(cleanup);

it('uses the assistant sparkles icon and switches to close when opened', () => {
  render(
    <I18nProvider>
      <QuickHelpButton onSelect={vi.fn()} onAsk={vi.fn()} />
    </I18nProvider>,
  );

  const button = screen.getByRole('button', { name: 'Hỗ trợ nhanh' });
  expect(button.querySelector('svg')?.innerHTML).toContain('m12 3 1.5 5.5');

  fireEvent.click(button);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(button.querySelector('svg')?.innerHTML).toContain('m6 6 12 12M18 6 6 18');
});
