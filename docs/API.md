# HTTP API

Auth: web uses an httpOnly session cookie. `/mcp` uses `Authorization: Bearer`.

| Method and path | Body or query | Returns |
|---|---|---|
| POST `/api/auth/signup` | name, email, password | user, sets cookie |
| POST `/api/auth/login` | email, password | user, sets cookie |
| POST `/api/auth/logout` | | 204 |
| GET, PUT `/api/me/profile` | diet, allergens, budget, city, address, lat, lng | profile (verifies address matches city via Nominatim + offline fallback) |
| POST `/api/location/reverse` | lat, lng | `{ city, address, lat, lng }` (400 if outside 6 supported cities) |
| GET `/api/location/route` | fromLat, fromLng, toLat, toLng | `{ points, distance_km, duration_min }` (OSRM driving route proxy) |
| GET `/api/wallet` | | `{ balance, transactions }` |
| POST `/api/wallet/topup` | amount, note? | `{ balance, transactions }` |
| GET, POST, DELETE `/api/me/tokens` | label | token shown once |
| POST `/api/eval/token` | diet, allergens, city, budget | `{ token }` |
| GET `/api/restaurants` | q, cuisine, veg, max_price, min_rating, max_eta, open_now | list with eta_min |
| GET `/api/restaurants/:id/menu` | | dishes, each with `allowed` and reason |
| GET `/api/cart` | | cart |
| POST `/api/cart/items` | dish_id, quantity, mode | cart |
| POST `/api/orders/preview` | | confirmation |
| POST `/api/orders` | confirmation_id, confirm_high_value, payment_method? (`cod`\|`wallet`\|`direct_upi`) | order |
| GET `/api/orders`, `/api/orders/:id` | | orders (`:id` includes `restaurant.lat/lng` and `delivery_coords`) |
| POST `/api/orders/:id/cancel` | | order |
| GET `/api/orders/:id/events` | | SSE: `status {status, at}` |
| POST `/api/group-carts` | | group cart with shareable `code` |
| GET `/api/group-carts/:code` | | public group cart (`order` includes `restaurant.lat/lng` and `delivery_coords`) |
| GET `/api/group-carts/:code/events` | | public SSE: `group_status` |
| POST `/api/group-carts/:code/items` | dish_id, quantity | group cart |
| POST `/api/group-carts/:code/checkout` | | host cart |
| POST `/api/chat` | session_id, message | SSE stream |
| GET `/healthz` | | `{ ok, db }` |

### `/api/eval/token` contract
- Creates a **new** user every call, no email or password.
- Address = centre of that city's restaurants in the dataset.
- Unknown city or diet: 400 with the allowed values. Unknown allergen: 400.
- Token lives 7 days. Rate limit 60 per minute per IP (raise if tests need it).

### Chat stream events
`text_delta`, `tool_start {name, args}`, `tool_end {name, ok, summary, ms}`, `cart {cart}`, `preview {confirmation}`, `order {order}`, `error {code, message}`, `done`.

Status codes: 400 invalid, 401 no auth, 404 not found **or not yours**, 409 state conflict, 422 blocked by a guardrail, 429 rate limit.
