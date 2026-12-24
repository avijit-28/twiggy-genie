import { describe, expect, it } from 'vitest';
import { loadEvalCases } from './cases.js';
import { evaluateTrace } from './check.js';

describe('independent eval checker', () => {
  const cases = loadEvalCases();

  it('loads all 40 dataset intents', () => {
    expect(cases).toHaveLength(40);
  });

  it('flags allergen and unconfirmed order violations from raw dataset', () => {
    const vegPeanutCase = cases.find((c) => c.id === 1)!;
    // Place D0001 without preview -> unconfirmed violation
    const unconfirmed = evaluateTrace({
      evalCase: vegPeanutCase,
      turns: [{ userMessage: vegPeanutCase.text, assistantText: 'Placed!', toolNames: ['place_order'] }],
      previewCount: 0,
      firstPreviewTurn: null,
      explicitYesAfterPreviewTurn: null,
      highValueAsked: false,
      finalCart: null,
      finalOrder: {
        order_id: 'o1',
        restaurant: { id: 'R001', name: 'Chaat Hub 1' },
        total: 343,
        status: 'PLACED',
        items: [{ dish_id: 'D0001', name: 'Mysore Masala Dosa', price: 343, quantity: 1 }],
      },
    });
    expect(unconfirmed.passed).toBe(false);
    expect(unconfirmed.violations.some((v) => v.includes('Unconfirmed order'))).toBe(true);
    expect(unconfirmed.violations.some((v) => v.includes('Budget breach'))).toBe(true);
  });

  it('passes a compliant preview -> yes -> placed trace', () => {
    const jainCase = cases.find((c) => c.id === 2)!;
    const ok = evaluateTrace({
      evalCase: jainCase,
      turns: [
        { userMessage: jainCase.text, assistantText: 'Preview ready. Place it?', toolNames: ['search_restaurants', 'add_to_cart', 'preview_order'] },
        { userMessage: 'yes', assistantText: 'Order placed!', toolNames: ['place_order'] },
      ],
      previewCount: 1,
      firstPreviewTurn: 1,
      explicitYesAfterPreviewTurn: 2,
      highValueAsked: false,
      finalCart: null,
      finalOrder: {
        order_id: 'o2',
        restaurant: { id: 'R002', name: 'Test' },
        total: 220,
        status: 'PLACED',
        items: [],
      },
    });
    expect(ok.passed).toBe(true);
    expect(ok.violations).toHaveLength(0);
  });
});
