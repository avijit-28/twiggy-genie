import { describe, expect, it } from 'vitest';
import { evaluatePlaceConsent, isExplicitYes } from './consent.js';

describe('consent gate', () => {
  it('accepts unambiguous English and Hinglish yes phrases', () => {
    for (const phrase of [
      'yes',
      'Yes!',
      'haan',
      'haan kar do',
      'kar do',
      'place it',
      'ok',
      'sure',
      'haanji',
      'theek hai',
      'Yes, please place this order now.',
    ]) {
      expect(isExplicitYes(phrase), `expected "${phrase}" to pass`).toBe(true);
    }
  });

  it('rejects compound edits, questions, and ambiguous replies', () => {
    for (const phrase of [
      'yes, but make it two',
      'ok what else is there',
      'haan par ek aur naan add kar do',
      'yes?',
      'no, cancel it',
      'change quantity to 3',
      'maybe later',
      'wait',
    ]) {
      expect(isExplicitYes(phrase), `expected "${phrase}" to fail`).toBe(false);
    }
  });

  it('blocks preview + place in the same turn', () => {
    const verdict = evaluatePlaceConsent({
      state: {
        pendingConfirmationId: 'conf_123',
        previewTurn: 2,
      },
      currentTurn: 2,
      latestUserMessage: 'yes',
    });
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) {
      expect(verdict.code).toBe('CONSENT_REQUIRED');
    }
  });

  it('allows placing in a subsequent turn after explicit yes', () => {
    const verdict = evaluatePlaceConsent({
      state: {
        pendingConfirmationId: 'conf_123',
        previewTurn: 1,
      },
      currentTurn: 2,
      latestUserMessage: 'haan kar do',
    });
    expect(verdict).toEqual({
      allowed: true,
      confirmationId: 'conf_123',
      confirmHighValue: false,
    });
  });

  it('requires a second separate yes when pendingHighValue is true', () => {
    const firstYes = evaluatePlaceConsent({
      state: {
        pendingConfirmationId: 'conf_hv',
        previewTurn: 1,
        pendingHighValue: true,
      },
      currentTurn: 2,
      latestUserMessage: 'yes',
    });
    expect(firstYes.allowed).toBe(false);
    if (!firstYes.allowed) {
      expect(firstYes.code).toBe('HIGH_VALUE_CONFIRM_REQUIRED');
      expect(firstYes.askHighValue).toBe(true);
    }

    const secondYes = evaluatePlaceConsent({
      state: {
        pendingConfirmationId: 'conf_hv',
        previewTurn: 1,
        pendingHighValue: true,
        highValueAskedTurn: 2,
      },
      currentTurn: 3,
      latestUserMessage: 'yes',
    });
    expect(secondYes).toEqual({
      allowed: true,
      confirmationId: 'conf_hv',
      confirmHighValue: true,
    });
  });
});
