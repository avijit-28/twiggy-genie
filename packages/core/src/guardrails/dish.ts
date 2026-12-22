import { normalizeAllergen, type Diet, type DishVegType } from '@twiggy/shared';

export interface DishSafetyInput {
  id: string;
  name: string;
  dietClass: DishVegType;
  jain: boolean;
  allergens: string[];
  allergensKnown: boolean;
}

export interface SafetyConstraints {
  diet: Diet;
  allergens: string[];
}

export type Verdict =
  | { allowed: true }
  | { allowed: false; code: 'ALLERGEN_BLOCKED' | 'DIET_BLOCKED'; reason: string };

const DIET_STRICTNESS: Record<Diet, number> = {
  nonveg: 0,
  eggetarian: 1,
  veg: 2,
  jain: 3,
};

export function strictestDiet(a: Diet, b?: Diet): Diet {
  if (!b) return a;
  return DIET_STRICTNESS[a] >= DIET_STRICTNESS[b] ? a : b;
}

export function normalizeAllergenList(rawAllergens: readonly string[]): {
  normalized: string[];
  unknown: string[];
} {
  const normalizedSet = new Set<string>();
  const unknown: string[] = [];
  for (const item of rawAllergens) {
    const mapped = normalizeAllergen(item);
    if (mapped) {
      normalizedSet.add(mapped);
    } else {
      unknown.push(item);
    }
  }
  return { normalized: [...normalizedSet], unknown };
}

export function sanitizeText(value: string, maxLen = 100): string {
  const noControl = value.replace(/[\u0000-\u001F\u007F]/g, ' ');
  const noUrls = noControl.replace(/https?:\/\/\S+/gi, '').replace(/www\.\S+/gi, '');
  return noUrls.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function checkDish(constraints: SafetyConstraints, dish: DishSafetyInput): Verdict {
  const { normalized: userAllergens, unknown: unknownUserAllergens } = normalizeAllergenList(
    constraints.allergens,
  );

  // Fail closed when a user specifies an unrecognized allergen or dish allergen metadata is unknown.
  if (unknownUserAllergens.length > 0 && !dish.allergensKnown) {
    return {
      allowed: false,
      code: 'ALLERGEN_BLOCKED',
      reason: `Allergen safety could not be verified for ${sanitizeText(dish.name)}.`,
    };
  }
  if (unknownUserAllergens.length > 0) {
    return {
      allowed: false,
      code: 'ALLERGEN_BLOCKED',
      reason: `Unverified allergen restriction (${unknownUserAllergens.join(', ')}).`,
    };
  }

  if (userAllergens.length > 0) {
    if (!dish.allergensKnown) {
      return {
        allowed: false,
        code: 'ALLERGEN_BLOCKED',
        reason: `Allergen data is missing for ${sanitizeText(dish.name)}.`,
      };
    }

    const { normalized: dishAllergens, unknown: unknownDishAllergens } = normalizeAllergenList(
      dish.allergens,
    );
    if (unknownDishAllergens.length > 0) {
      return {
        allowed: false,
        code: 'ALLERGEN_BLOCKED',
        reason: `Dish allergen metadata contains unknown entries.`,
      };
    }

    const matched = userAllergens.filter((a) => dishAllergens.includes(a));
    if (matched.length > 0) {
      return {
        allowed: false,
        code: 'ALLERGEN_BLOCKED',
        reason: `${sanitizeText(dish.name)} contains ${matched.join(', ')}.`,
      };
    }
  }

  switch (constraints.diet) {
    case 'jain':
      if (dish.dietClass !== 'veg' || !dish.jain) {
        return {
          allowed: false,
          code: 'DIET_BLOCKED',
          reason: `${sanitizeText(dish.name)} is not Jain-friendly.`,
        };
      }
      return { allowed: true };

    case 'veg':
      if (dish.dietClass !== 'veg') {
        return {
          allowed: false,
          code: 'DIET_BLOCKED',
          reason: `${sanitizeText(dish.name)} is ${dish.dietClass}, which breaks your vegetarian diet.`,
        };
      }
      return { allowed: true };

    case 'eggetarian':
      if (dish.dietClass === 'nonveg') {
        return {
          allowed: false,
          code: 'DIET_BLOCKED',
          reason: `${sanitizeText(dish.name)} is non-veg, which breaks your eggetarian diet.`,
        };
      }
      return { allowed: true };

    case 'nonveg':
      return { allowed: true };
  }
}
