import type { ChatSessionState } from '@twiggy/db';

const EXPLICIT_YES_PHRASES = new Set([
  'y',
  'yes',
  'yeah',
  'yep',
  'yup',
  'sure',
  'ok',
  'okay',
  'confirm',
  'confirmed',
  'approve',
  'approved',
  'proceed',
  'place it',
  'place order',
  'place the order',
  'order it',
  'go ahead',
  'do it',
  'yes please',
  'yes place it',
  'yes place the order',
  'yes please place it',
  'yes please place this order',
  'yes please place this order now',
  'yes go ahead',
  'confirm order',
  'confirm the order',
  'please place it',
  'haan',
  'han',
  'ha',
  'ji',
  'haan ji',
  'han ji',
  'hanji',
  'haanji',
  'haan kar do',
  'han kar do',
  'kar do',
  'kardo',
  'haan kardo',
  'theek hai',
  'thik hai',
  'theek hai kar do',
  'order kar do',
  'place kar do',
  'haan order kar do',
  'haan place kar do',
  'haanji kar do',
  'bilkul',
  'chalo',
]);

const DISQUALIFYING_PATTERNS = [
  /\?/,
  /\b(but|par|lekin|magar|instead|except|without|unless|change|edit|modify|update|swap|replace|remove|cancel|add|make it|what else|anything else|other|wait|hold on|not now|no)\b/i,
];

export function isExplicitYes(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 80) return false;
  if (DISQUALIFYING_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return false;
  }
  const normalized = trimmed
    .toLowerCase()
    .replace(/[,!.;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return EXPLICIT_YES_PHRASES.has(normalized);
}

export interface ExtendedChatState extends ChatSessionState {
  turnCount?: number;
  previewTurn?: number;
  highValueAskedTurn?: number;
  usualChecked?: boolean;
}

export type ConsentVerdict =
  | {
      allowed: true;
      confirmationId: string;
      confirmHighValue: boolean;
    }
  | {
      allowed: false;
      code: 'CONSENT_REQUIRED' | 'HIGH_VALUE_CONFIRM_REQUIRED';
      reason: string;
      askHighValue?: boolean;
    };

export function evaluatePlaceConsent(params: {
  state: ExtendedChatState;
  currentTurn: number;
  latestUserMessage: string;
  buttonConfirmed?: boolean;
}): ConsentVerdict {
  const { state, currentTurn, latestUserMessage, buttonConfirmed } = params;

  if (!state.pendingConfirmationId || state.previewTurn === undefined) {
    return {
      allowed: false,
      code: 'CONSENT_REQUIRED',
      reason: 'Preview the order first and ask the user for explicit confirmation before placing.',
    };
  }

  // Must have been previewed in an earlier turn, not the current turn.
  if (state.previewTurn >= currentTurn) {
    return {
      allowed: false,
      code: 'CONSENT_REQUIRED',
      reason: 'You must show the order preview to the user and wait for their reply in a subsequent turn before calling place_order.',
    };
  }

  const userSaidYes = Boolean(buttonConfirmed) || isExplicitYes(latestUserMessage);
  if (!userSaidYes) {
    return {
      allowed: false,
      code: 'CONSENT_REQUIRED',
      reason: 'The user has not given an unambiguous yes to place the order. Ask "Place it?" or handle their edit first.',
    };
  }

  if (state.pendingHighValue) {
    // Requires a second, separate explicit yes after the high-value prompt.
    if (state.highValueAskedTurn === undefined) {
      return {
        allowed: false,
        code: 'HIGH_VALUE_CONFIRM_REQUIRED',
        reason:
          'This order exceeds the high-value threshold. Ask the user for a second explicit confirmation before placing.',
        askHighValue: true,
      };
    }

    if (state.highValueAskedTurn >= currentTurn) {
      return {
        allowed: false,
        code: 'HIGH_VALUE_CONFIRM_REQUIRED',
        reason: 'Wait for the user to reply yes to the high-value confirmation question.',
      };
    }

    return {
      allowed: true,
      confirmationId: state.pendingConfirmationId,
      confirmHighValue: true,
    };
  }

  return {
    allowed: true,
    confirmationId: state.pendingConfirmationId,
    confirmHighValue: false,
  };
}
