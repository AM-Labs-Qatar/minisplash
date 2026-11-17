import { afterEach, describe, expect, it } from 'vitest';
import { clearWizardSession, loadWizardSession, saveWizardSession } from './wizard-session';

afterEach(() => {
  clearWizardSession();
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
