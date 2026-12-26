import { z } from 'zod';

export const CITIES = [
  'Bengaluru',
  'Chennai',
  'Delhi',
  'Hyderabad',
  'Mumbai',
  'Pune',
] as const;

export const DIETS = ['veg', 'jain', 'eggetarian', 'nonveg'] as const;
export const DISH_VEG_TYPES = ['veg', 'egg', 'nonveg'] as const;
export const CANONICAL_ALLERGENS = [
  'dairy',
  'egg',
  'gluten',
  'peanut',
  'shellfish',
  'soy',
  'tree_nut',
] as const;

export const ORDER_STATUSES = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;

export const CitySchema = z.enum(CITIES);
export const DietSchema = z.enum(DIETS);
export const DishVegTypeSchema = z.enum(DISH_VEG_TYPES);
export const AllergenSchema = z.enum(CANONICAL_ALLERGENS);
export const OrderStatusSchema = z.enum(ORDER_STATUSES);

export type City = z.infer<typeof CitySchema>;
export type Diet = z.infer<typeof DietSchema>;
export type DishVegType = z.infer<typeof DishVegTypeSchema>;
export type Allergen = z.infer<typeof AllergenSchema>;
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const ALLERGEN_SYNONYMS: Record<string, Allergen | 'sesame'> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  moongphali: 'peanut',
  mungfali: 'peanut',
  dairy: 'dairy',
  milk: 'dairy',
  doodh: 'dairy',
  paneer: 'dairy',
  cheese: 'dairy',
  butter: 'dairy',
  ghee: 'dairy',
  cream: 'dairy',
  curd: 'dairy',
  gluten: 'gluten',
  wheat: 'gluten',
  atta: 'gluten',
  maida: 'gluten',
  tree_nut: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  treenut: 'tree_nut',
  treenuts: 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  kaju: 'tree_nut',
  almond: 'tree_nut',
  almonds: 'tree_nut',
  badam: 'tree_nut',
  pistachio: 'tree_nut',
  pista: 'tree_nut',
  walnut: 'tree_nut',
  egg: 'egg',
  eggs: 'egg',
  anda: 'egg',
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  soybeans: 'soy',
  shellfish: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  shrimp: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
  sesame: 'sesame',
  til: 'sesame',
};

export function normalizeAllergen(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (cleaned in ALLERGEN_SYNONYMS) {
    return ALLERGEN_SYNONYMS[cleaned] ?? null;
  }
  const underscored = cleaned.replace(/\s+/g, '_');
  if (underscored in ALLERGEN_SYNONYMS) {
    return ALLERGEN_SYNONYMS[underscored] ?? null;
  }
  return null;
}

export const SignupSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(8).max(128),
});

export const LoginSchema = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(1).max(128),
});

export const ProfileUpdateSchema = z.object({
  diet: DietSchema,
  allergens: z.array(z.string().trim().min(1).max(40)).max(20),
  budget: z.number().int().min(50).max(50000),
  city: CitySchema,
  address: z.string().trim().min(3).max(300),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const EvalTokenSchema = z.object({
  diet: DietSchema,
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  city: CitySchema,
  budget: z.number().int().min(50).max(50000).default(500),
});

export const CreateTokenSchema = z.object({
  label: z.string().trim().min(1).max(80).default('MCP Client'),
});

export const SearchRestaurantsSchema = z.object({
  query: z.string().trim().max(120).optional(),
  cuisine: z.string().trim().max(60).optional(),
  veg_only: z.boolean().optional(),
  max_price: z.number().int().min(1).max(50000).optional(),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta_min: z.number().int().min(1).max(180).optional(),
  spice_min: z.number().int().min(0).max(5).optional(),
  spice_max: z.number().int().min(0).max(5).optional(),
  exclude_allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  open_now: z.boolean().optional(),
  limit: z.number().int().min(1).max(30).default(10),
});

export const GetMenuSchema = z.object({
  restaurant_id: z.string().trim().min(1).max(32),
  include_blocked: z.boolean().default(false),
});

export const AddToCartSchema = z.object({
  dish_id: z.string().trim().min(1).max(32),
  quantity: z.number().int().min(0).max(20).default(1),
  mode: z.enum(['add', 'set']).default('add'),
  replace_cart: z.boolean().default(false),
  exclude_allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  max_budget: z.number().int().min(1).max(50000).optional(),
});

export const PaymentMethodSchema = z.enum(['cod', 'wallet', 'direct_upi']);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const PaymentStatusSchema = z.enum(['PENDING', 'PAID', 'REFUNDED']);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export const PlaceOrderSchema = z.object({
  confirmation_id: z.string().trim().min(1).max(128),
  confirm_high_value: z.boolean().optional(),
  payment_method: PaymentMethodSchema.optional(),
});

export const WalletTopupSchema = z.object({
  amount: z.number().int().min(1).max(20000),
  note: z.string().trim().min(1).max(200).optional(),
});

export const WalletToolSchema = z.object({
  action: z.enum(['balance', 'history', 'topup']),
  amount: z.number().int().min(1).max(20000).optional(),
  note: z.string().trim().min(1).max(200).optional(),
});

export const OrderIdSchema = z.object({
  order_id: z.string().uuid(),
});

export const ChatRequestSchema = z.object({
  session_id: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(2000),
  consent_action: z.enum(['place_order', 'confirm_high_value']).optional(),
});

export const GroupCartItemSchema = z.object({
  dish_id: z.string().trim().min(1).max(32),
  quantity: z.number().int().min(1).max(20).default(1),
});

export const ReverseGeocodeSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

