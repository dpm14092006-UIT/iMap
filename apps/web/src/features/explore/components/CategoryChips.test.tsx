// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../../shared/i18n/I18nProvider';
import { poiCatalog, poiCategoryOrder } from '../domain/poiCatalog';
import { CategoryChips } from './CategoryChips';

class TestResizeObserver {
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', TestResizeObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('CategoryChips', () => {
  it('colors every category icon from its POI catalog entry and preserves selection', () => {
    const onSelect = vi.fn();
    render(
      <I18nProvider>
        <CategoryChips active={null} onSelect={onSelect} />
      </I18nProvider>,
    );

    const iconColors = poiCategoryOrder.map((category) => {
      const chip = screen.getByRole('button', { name: poiCatalog[category].label });
      const iconBox = chip.querySelector('span');
      expect(iconBox).not.toBeNull();
      expect(iconBox?.style.color).not.toBe('');
      return iconBox!.style.color;
    });
    expect(new Set(iconColors).size).toBe(poiCategoryOrder.length);

    fireEvent.click(screen.getByRole('button', { name: 'Cà phê' }));
    expect(onSelect).toHaveBeenCalledWith({ category: 'cafe' });
  });
});
