export interface MealContext {
  slot: 'breakfast' | 'lunch' | 'snacks' | 'dinner';
  label: string;
  greeting: string;
  suggestions: string[];
}

export function getIstMealContext(now = new Date()): MealContext {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  });
  const hour = Number(formatter.formatToParts(now).find((p) => p.type === 'hour')?.value ?? '12') % 24;

  if (hour >= 6 && hour < 11) {
    return {
      slot: 'breakfast',
      label: 'Breakfast',
      greeting: 'Good morning! Light breakfast ideas',
      suggestions: [
        'Masala dosa and coffee under ₹250',
        'Idli sambar under ₹200',
        'Something light for breakfast',
      ],
    };
  }
  if (hour >= 11 && hour < 16) {
    return {
      slot: 'lunch',
      label: 'Lunch',
      greeting: 'Lunchtime! Quick meals in 30 min',
      suggestions: [
        'Veg thali or paneer bowl under ₹350',
        'Quick lunch under ₹300 within 30 min',
        'Kuch chatpata lunch dikhao',
      ],
    };
  }
  if (hour >= 16 && hour < 19) {
    return {
      slot: 'snacks',
      label: 'Evening Snacks',
      greeting: 'Chai time! Evening snacks & chaat',
      suggestions: [
        'Samosa or chaat under ₹200',
        'Kuch teekha evening snack dikhao',
        'Something sweet under ₹200',
      ],
    };
  }
  return {
    slot: 'dinner',
    label: 'Dinner',
    greeting: 'Dinner time! Warm picks for tonight',
    suggestions: [
      'Order something spicy under ₹300, veg, within 30 minutes',
      'Biryani or paneer masala for dinner',
      'Kuch halka dinner dikhao',
    ],
  };
}
