export const CITIES = [
  'Bengaluru',
  'Chennai',
  'Delhi',
  'Hyderabad',
  'Mumbai',
  'Pune',
] as const;

export const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export const DIETS = [
  { value: 'veg', label: 'Pure Veg' },
  { value: 'jain', label: 'Jain' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'nonveg', label: 'Non-Veg' },
] as const;

export const CANONICAL_ALLERGENS = [
  'dairy',
  'egg',
  'gluten',
  'peanut',
  'shellfish',
  'soy',
  'tree_nut',
] as const;

export interface UserProfile {
  userId: string;
  diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
  allergens: string[];
  budget: number;
  city: string;
  address: string;
  lat: number;
  lng: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface CartItem {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  line_total: number;
  diet_class: 'veg' | 'egg' | 'nonveg';
  jain: boolean;
  spice_level: number;
  allergens: string[];
  prep_min: number;
}

export interface CartView {
  restaurant: {
    id: string;
    name: string;
    is_open: boolean;
  } | null;
  items: CartItem[];
  total: number;
  eta_min: number | null;
  exclude_allergens: string[];
  max_budget: number | null;
  version: number;
  warnings: string[];
}

export interface OrderConfirmation {
  confirmation_id: string;
  restaurant: { id: string; name: string };
  items: Array<{
    dish_id: string;
    name: string;
    price: number;
    quantity: number;
    line_total: number;
  }>;
  total: number;
  address: string;
  eta_min: number;
  expires_at: string;
  requires_high_value_confirm: boolean;
  warnings: string[];
}

export type PaymentMethod = 'cod' | 'wallet' | 'direct_upi';
export type PaymentStatus = 'PENDING' | 'PAID' | 'REFUNDED';

export interface WalletTransaction {
  id: string;
  type: 'CREDIT' | 'DEBIT' | 'REFUND';
  amount: number;
  balance_after: number;
  order_id: string | null;
  note: string;
  created_at: string;
}

export interface WalletView {
  balance: number;
  transactions: WalletTransaction[];
}

export interface OrderSummary {
  order_id: string;
  restaurant: { id: string; name: string };
  total: number;
  status: string;
  eta_min: number;
  eta_remaining_min: number;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  placed_at: string;
  can_cancel: boolean;
}

export interface OrderDetail extends OrderSummary {
  restaurant: { id: string; name: string; lat?: number; lng?: number };
  delivery_coords?: { lat: number; lng: number } | null;
  items: Array<{ dish_id: string; name: string; price: number; quantity: number }>;
  address: string;
  group_code?: string | null;
  cancelled_at: string | null;
  timeline: Array<{ status: string; at: string; completed: boolean }>;
}

export interface UsualOrder {
  restaurant_id: string;
  restaurant_name: string;
  order_count: number;
  last_ordered_at: string;
  items: Array<{ dish_id: string; name: string; price: number; quantity: number }>;
  total: number;
}

export interface RestaurantMatch {
  id: string;
  name: string;
  cuisines: string[];
  rating: number;
  eta_min: number;
  is_open: boolean;
  matching_dishes: Array<{
    id: string;
    name: string;
    price: number;
    diet_class: 'veg' | 'egg' | 'nonveg';
    jain: boolean;
    spice_level: number;
    allergens: string[];
    prep_min: number;
  }>;
}

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly hint?: string,
    public readonly status?: number,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      String(data.code ?? 'API_ERROR'),
      String(data.message ?? `Request failed (${res.status})`),
      data.hint ? String(data.hint) : undefined,
      res.status,
    );
  }
  return data as T;
}

export function formatOrderStatus(status: string): string {
  switch (status) {
    case 'PLACED':
      return 'Placed';
    case 'ACCEPTED':
      return 'Accepted';
    case 'PREPARING':
      return 'Preparing';
    case 'OUT_FOR_DELIVERY':
      return 'Out for delivery';
    case 'DELIVERED':
      return 'Delivered';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

export interface ChatStreamHandlers {
  onSession?: (sessionId: string) => void;
  onTextDelta?: (text: string) => void;
  onToolStart?: (data: { name: string; args: Record<string, unknown> }) => void;
  onToolEnd?: (data: { name: string; ok: boolean; summary: string; ms: number }) => void;
  onCart?: (cart: CartView) => void;
  onPreview?: (confirmation: OrderConfirmation) => void;
  onOrder?: (order: { order_id: string; status: string; total: number; eta_min: number }) => void;
  onError?: (err: { code: string; message: string }) => void;
  onDone?: () => void;
}

export async function streamChat(
  body: { session_id?: string; message: string; consent_action?: 'place_order' | 'confirm_high_value' },
  handlers: ChatStreamHandlers,
) {
  const res = await fetch('/api/chat', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new ApiError(
      String(data.code ?? 'CHAT_ERROR'),
      String(data.message ?? `Chat failed (${res.status})`),
      data.hint ? String(data.hint) : undefined,
      res.status,
    );
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Readable stream not supported');

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      if (!block.trim() || block.startsWith(':')) continue;
      let eventName = 'message';
      let dataLine = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLine += line.slice(5).trim();
        }
      }
      if (!dataLine) continue;
      const payload = JSON.parse(dataLine) as Record<string, unknown>;

      switch (eventName) {
        case 'session':
          handlers.onSession?.(String(payload.session_id));
          break;
        case 'text_delta':
          handlers.onTextDelta?.(String(payload.text ?? ''));
          break;
        case 'tool_start':
          handlers.onToolStart?.(payload as { name: string; args: Record<string, unknown> });
          break;
        case 'tool_end':
          handlers.onToolEnd?.(
            payload as { name: string; ok: boolean; summary: string; ms: number },
          );
          break;
        case 'cart':
          handlers.onCart?.(payload.cart as CartView);
          break;
        case 'preview':
          handlers.onPreview?.(payload.confirmation as OrderConfirmation);
          break;
        case 'order':
          handlers.onOrder?.(
            payload.order as { order_id: string; status: string; total: number; eta_min: number },
          );
          break;
        case 'error':
          handlers.onError?.(payload as { code: string; message: string });
          break;
        case 'done':
          handlers.onDone?.();
          break;
      }
    }
  }
}
