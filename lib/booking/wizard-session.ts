import { WIZARD_STEPS, type WizardDraft, type WizardStep } from './wizard';

export type WizardSession = {
  packageId: string;
  step: WizardStep;
  date: string | null;
  draft: WizardDraft;
  gateway: boolean;
};

const KEY = 'minisplash.wizard.v1';

function storage(): Storage | null {
  try {
    const store = globalThis.sessionStorage;
    return store ?? null;
  } catch {
    return null;
  }
}

export function saveWizardSession(session: WizardSession): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(KEY, JSON.stringify(session));
  } catch {
    // Ignore quota / private-mode failures.
  }
}

export function loadWizardSession(packageId: string): WizardSession | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WizardSession>;
    if (parsed.packageId !== packageId) return null;
    if (!parsed.step || !(WIZARD_STEPS as readonly string[]).includes(parsed.step)) return null;
    if (parsed.date != null && typeof parsed.date !== 'string') return null;
    if (!parsed.draft || typeof parsed.draft !== 'object') return null;
    return {
      packageId,
      step: parsed.step as WizardStep,
      date: parsed.date ?? null,
      draft: parsed.draft as WizardDraft,
      gateway: Boolean(parsed.gateway),
    };
  } catch {
    return null;
  }
}

export function clearWizardSession(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(KEY);
  } catch {
    // Ignore.
  }
}
