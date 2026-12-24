const FOOD_IMAGES = {
  biryani: '/images/biryani-hero.jpg',
  paneer: '/images/paneer-dish.jpg',
  dosa: '/images/dosa-dish.jpg',
  dal: '/images/dal-dish.jpg',
} as const;

export function getFoodImage(name: string, cuisine?: string): string {
  const text = `${name} ${cuisine ?? ''}`.toLowerCase();
  if (
    text.includes('dosa') ||
    text.includes('idli') ||
    text.includes('south indian') ||
    text.includes('uttapam') ||
    text.includes('vada')
  ) {
    return FOOD_IMAGES.dosa;
  }
  if (
    text.includes('paneer') ||
    text.includes('tikka') ||
    text.includes('masala') ||
    text.includes('butter') ||
    text.includes('curry')
  ) {
    return FOOD_IMAGES.paneer;
  }
  if (
    text.includes('dal') ||
    text.includes('naan') ||
    text.includes('roti') ||
    text.includes('paratha') ||
    text.includes('thali') ||
    text.includes('north indian')
  ) {
    return FOOD_IMAGES.dal;
  }
  return FOOD_IMAGES.biryani;
}
