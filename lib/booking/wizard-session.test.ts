import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearWizardSession, loadWizardSession, saveWizardSession } from './wizard-session';

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  });
});

afterEach(() => {
  clearWizardSession();
  vi.unstubAllGlobals();
});

describe('wizard session', () => {
  it('round-trips progress for the same package', () => {
    saveWizardSession({
      packageId: 'lets',
      step: 'details',
      date: '2026-11-25',
      draft: { name: ['Aisha'], 'opt-pool': ['Music Pool'] },
      gateway: false,
    });
    expect(loadWizardSession('lets')).toEqual({
      packageId: 'lets',
      step: 'details',
      date: '2026-11-25',
      draft: { name: ['Aisha'], 'opt-pool': ['Music Pool'] },
      gateway: false,
    });
    expect(loadWizardSession('mini')).toBeNull();
  });

  it('rejects a corrupt payload', () => {
    sessionStorage.setItem('minisplash.wizard.v1', '{not-json');
    expect(loadWizardSession('lets')).toBeNull();
  });
});
