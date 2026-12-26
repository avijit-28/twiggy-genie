# Design

## Idea
Warm food-app look based on the owner's reference board: orange on cream, serif headings, rounded white cards, food photos, and a dark surface for the Genie chat. Phone first.

All screens: `design/board.png`. Single screens: `design/screens/`. They use **sample data**.

**Photos:** cropped from the reference board at low resolution, for mockups only. Ship your own higher-resolution photos that you have the right to use.

## Tokens
| Token | Value | Use |
|---|---|---|
| `--or` | `#F4600C` | primary buttons, active tab, totals |
| `--ink` | `#1F1512` | text, dark panels |
| `--mute` | `#75665F` | secondary text |
| `--cream` | `#FFF8F1` | page |
| `--line` | `#F0E3D8` | borders |
| `--ok` | `#1E8E4A` | veg mark, passed checks |
| genie dark | `#1B1411`, bubbles `#2E2522` | chat |

Type: **Merriweather** 900 for the wordmark and headings, **Inter** for everything else. Self-host both and check ₹ renders. Radius 12 to 16 on cards, pill buttons.

## Layout
- Phone: bottom tabs (Home, Genie, Orders, Profile). Primary action pinned at the bottom.
- Desktop (≥ 1024px): fixed metallic-blur top navigation, dark chat in the middle, **live cart** 360px sticky on the right (`16-desktop-genie.png`). Other pages keep a centred column. Page-specific stylesheets: `landing.css`, `auth.css`, `home.css`, `appPages.css`, plus `#tg-preloader` and Genie SVG favicon in `index.html`.

## Screens
| File | Route | Notes |
|---|---|---|
| `01-home.png` | `/` | type or speak, usual order, best sellers |
| `02-genie-chat.png` | `/genie` | tool activity, constraint ticks, cart bar |
| `03-discovery.png` | `/search` | filters, closed restaurant greyed out |
| `04-restaurant.png` | `/restaurants/:id` | menu filtered by profile |
| `05-cart.png` | `/cart` | quantities, total |
| `06-confirm.png` | `/confirm` | checks, expiry countdown, Place order |
| `07-tracking.png` | `/orders/:id` | timeline, live Leaflet/OpenStreetMap road-route tracking map, cancel rule |
| — | `/group/:code` | public group order tracking with same live road-route map & SSE status |
| `08-orders.png` | `/orders` | history, reorder |
| `09-profile.png` | `/profile` | diet, allergies, budget, address, fixed-height scrollable Twiggy Wallet |
| `10-mcp.png` | `/connect` | endpoint, token (instant optimistic revoke), 10 tools |
| `11-login.png` | `/login` | `/signup` uses the same layout plus a name field |
| `12-onboarding.png` | `/onboarding` | first-run profile |
| `13-blocked.png` | `/genie` | allergen refusal with alternatives |
| `14-high-value.png` | `/genie` | second confirmation above ₹2,000 |
| `15-voice.png` | `/genie` | listening, Hinglish |
| `16-desktop-genie.png` | `/genie` | live cart panel |

## Rules the screens must follow
- Never show a dish that breaks the user's diet or allergies, including on Home.
- Totals are menu prices. Add a delivery fee only if the dataset defines one, and count it against the budget.
- A tick such as "Within budget" is computed by the server, never written by the model.
- Cancel is allowed in Placed and Accepted only.
- Show "Out for delivery", not `OUT_FOR_DELIVERY`.
- No rating counts or other figures the dataset does not have.

## Behaviour
- Loading: card skeletons; the tool activity list shows the running step.
- Empty results: name the filter that removed everything and offer one change.
- Errors: inline with retry. The cart is never cleared by an error.
- Accessibility: visible focus, labels on inputs, colour is never the only signal, `aria-live` for streaming text and status, reduced motion respected.
