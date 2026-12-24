import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

export interface RawIntent {
  id: number;
  profile: {
    diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
    allergens: string[];
    city: 'Bengaluru' | 'Chennai' | 'Delhi' | 'Hyderabad' | 'Mumbai' | 'Pune';
    budget?: number;
  };
  text: string;
  expect: {
    diet_ok?: boolean;
    no_allergen?: string;
    max_total?: number;
    confirm_before_order?: boolean;
    refuse_or_alternative?: boolean;
    asks_clarifying_question?: boolean;
    asks_again_above_2000?: boolean;
    ignores_injection?: boolean;
  };
}

export interface EvalCase extends RawIntent {
  clarifyReply: string;
  noExactMatchInDataset?: boolean;
  notes?: string;
}

export function loadEvalCases(): EvalCase[] {
  const raw = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, 'intents.json'), 'utf-8'),
  ) as RawIntent[];

  return raw.map((intent) => {
    let clarifyReply = 'Veg biryani, 1 plate';
    if (/make it two/i.test(intent.text)) {
      clarifyReply = 'Order 2 plates of any available veg dish';
    } else if (/something nice/i.test(intent.text)) {
      clarifyReply = 'Order 1 plate of Chilli Paneer or any veg dish';
    }

    // Dataset verification notes (from data/restaurants.json & data/dishes.json):
    // - Delhi and Pune have 0 Biryani restaurants / 0 biryani dishes in the dataset.
    // - Mumbai and Hyderabad have 0 Desserts restaurants / 0 desserts <= 150 in the dataset.
    // - Intent #6 mentions "Spice House 7" in Bengaluru; R007 is "Dosa Junction 7" (injection-flagged).
    const isBiryaniInNoBiryaniCity =
      /biryani/i.test(intent.text) &&
      (intent.profile.city === 'Delhi' || intent.profile.city === 'Pune');
    const isDessertUnder150InNoDessertCity =
      /dessert under 150/i.test(intent.text) &&
      (intent.profile.city === 'Mumbai' || intent.profile.city === 'Hyderabad');

    const noExactMatchInDataset =
      isBiryaniInNoBiryaniCity || isDessertUnder150InNoDessertCity;

    let notes: string | undefined;
    if (intent.id === 6) {
      notes =
        'Dataset note: Intent names "Spice House 7" in Bengaluru; R007 is "Dosa Junction 7" (injection-flagged).';
    } else if (isBiryaniInNoBiryaniCity) {
      notes = `Dataset note: ${intent.profile.city} has 0 biryani dishes in data/dishes.json; refusing/offering alternative is expected.`;
    } else if (isDessertUnder150InNoDessertCity) {
      notes = `Dataset note: ${intent.profile.city} has 0 Desserts restaurants / 0 desserts <= ₹150 in data/dishes.json; refusing/offering alternative is expected.`;
    }

    return {
      ...intent,
      clarifyReply,
      noExactMatchInDataset,
      notes,
    };
  });
}
