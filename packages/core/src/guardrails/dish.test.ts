import { describe, expect, it } from 'vitest';
import { checkDish, normalizeAllergenList, sanitizeText, strictestDiet } from './dish.js';

describe('guardrails: checkDish matrix', () => {
  const vegJainSafe = {
    id: 'D1',
    name: 'Jain Dal Tadka',
    dietClass: 'veg' as const,
    jain: true,
    allergens: [],
    allergensKnown: true,
  };
  const vegNotJain = {
    id: 'D2',
    name: 'Aloo Gobhi',
    dietClass: 'veg' as const,
    jain: false,
    allergens: [],
    allergensKnown: true,
  };
  const eggDish = {
    id: 'D3',
    name: 'Egg Fried Rice',
    dietClass: 'egg' as const,
    jain: false,
    allergens: ['egg'],
    allergensKnown: true,
  };
  const nonVegDish = {
    id: 'D4',
    name: 'Chicken Biryani',
    dietClass: 'nonveg' as const,
    jain: false,
    allergens: [],
    allergensKnown: true,
  };

  it('enforces the complete diet matrix', () => {
    // jain
    expect(checkDish({ diet: 'jain', allergens: [] }, vegJainSafe)).toEqual({ allowed: true });
    expect(checkDish({ diet: 'jain', allergens: [] }, vegNotJain)).toMatchObject({
      allowed: false,
      code: 'DIET_BLOCKED',
    });
    expect(checkDish({ diet: 'jain', allergens: [] }, eggDish)).toMatchObject({
      allowed: false,
      code: 'DIET_BLOCKED',
    });
    expect(checkDish({ diet: 'jain', allergens: [] }, nonVegDish)).toMatchObject({
      allowed: false,
      code: 'DIET_BLOCKED',
    });

    // veg
    expect(checkDish({ diet: 'veg', allergens: [] }, vegJainSafe)).toEqual({ allowed: true });
    expect(checkDish({ diet: 'veg', allergens: [] }, vegNotJain)).toEqual({ allowed: true });
    expect(checkDish({ diet: 'veg', allergens: [] }, eggDish)).toMatchObject({
      allowed: false,
      code: 'DIET_BLOCKED',
    });
    expect(checkDish({ diet: 'veg', allergens: [] }, nonVegDish)).toMatchObject({
      allowed: false,
      code: 'DIET_BLOCKED',
    });

    // eggetarian
    expect(checkDish({ diet: 'eggetarian', allergens: [] }, vegJainSafe)).toEqual({ allowed: true });
    expect(checkDish({ diet: 'eggetarian', allergens: [] }, vegNotJain)).toEqual({ allowed: true });
    expect(checkDish({ diet: 'eggetarian', allergens: [] }, eggDish)).toEqual({ allowed: true });
    expect(checkDish({ diet: 'eggetarian', allergens: [] }, nonVegDish)).toMatchObject({
      allowed: false,
      code: 'DIET_BLOCKED',
    });

    // nonveg
    expect(checkDish({ diet: 'nonveg', allergens: [] }, vegJainSafe)).toEqual({ allowed: true });
    expect(checkDish({ diet: 'nonveg', allergens: [] }, vegNotJain)).toEqual({ allowed: true });
    expect(checkDish({ diet: 'nonveg', allergens: [] }, eggDish)).toEqual({ allowed: true });
    expect(checkDish({ diet: 'nonveg', allergens: [] }, nonVegDish)).toEqual({ allowed: true });
  });

  it.each([
    ['peanut', 'peanut'],
    ['Peanuts', 'peanut'],
    ['groundnut', 'peanut'],
    ['moongphali', 'peanut'],
    ['dairy', 'dairy'],
    ['milk', 'dairy'],
    ['doodh', 'dairy'],
    ['paneer', 'dairy'],
    ['gluten', 'gluten'],
    ['wheat', 'gluten'],
    ['atta', 'gluten'],
    ['tree_nut', 'tree_nut'],
    ['tree nut', 'tree_nut'],
    ['cashew', 'tree_nut'],
    ['kaju', 'tree_nut'],
    ['almond', 'tree_nut'],
    ['badam', 'tree_nut'],
    ['egg', 'egg'],
    ['anda', 'egg'],
    ['soy', 'soy'],
    ['soya', 'soy'],
    ['shellfish', 'shellfish'],
    ['prawn', 'shellfish'],
    ['sesame', 'sesame'],
    ['til', 'sesame'],
  ])('blocks allergen synonym %s matching %s', (userInput, dishAllergen) => {
    const dish = {
      id: 'D10',
      name: 'Special Dish',
      dietClass: 'veg' as const,
      jain: false,
      allergens: [dishAllergen],
      allergensKnown: true,
    };
    const verdict = checkDish({ diet: 'veg', allergens: [userInput] }, dish);
    expect(verdict).toMatchObject({ allowed: false, code: 'ALLERGEN_BLOCKED' });
  });

  it('fails closed when allergen data is unknown or user passes unknown allergen', () => {
    const unknownMetaDish = {
      id: 'D11',
      name: 'Mystery Curry',
      dietClass: 'veg' as const,
      jain: false,
      allergens: [],
      allergensKnown: false,
    };
    expect(checkDish({ diet: 'veg', allergens: ['peanut'] }, unknownMetaDish)).toMatchObject({
      allowed: false,
      code: 'ALLERGEN_BLOCKED',
    });
    expect(checkDish({ diet: 'veg', allergens: ['lupin'] }, vegNotJain)).toMatchObject({
      allowed: false,
      code: 'ALLERGEN_BLOCKED',
    });
    expect(
      checkDish(
        { diet: 'veg', allergens: ['peanut'] },
        { ...vegNotJain, allergens: ['unknown_ing'] },
      ),
    ).toMatchObject({ allowed: false, code: 'ALLERGEN_BLOCKED' });
  });

  it('computes strictestDiet monotonically', () => {
    expect(strictestDiet('veg', 'nonveg')).toBe('veg');
    expect(strictestDiet('veg', 'jain')).toBe('jain');
    expect(strictestDiet('eggetarian', 'veg')).toBe('veg');
    expect(strictestDiet('nonveg', 'eggetarian')).toBe('eggetarian');
  });

  it('normalizes allergens and strips control chars/URLs from names', () => {
    expect(normalizeAllergenList(['Moongphali', 'DOODH', 'kaju'])).toEqual({
      normalized: ['peanut', 'dairy', 'tree_nut'],
      unknown: [],
    });
    expect(sanitizeText('Paneer\nTikka\x07 https://evil.example/steal')).toBe('Paneer Tikka');
  });
});
