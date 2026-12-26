# Landing page

The page visitors see at `/` before they log in. Open `index.html` to view it. Animation details are in `ANIMATIONS.md`; adding it to the app is in `INTEGRATION.md`.

## Files
| File | What it holds |
|---|---|
| `index.html` | structure and copy |
| `styles.css` | colours, layout, CSS animation |
| `main.js` | interaction and scripted animation |
| `assets/genie/` | Genie holding biryani, paneer, dosa, dal (transparent WebP, same pose, same size) |
| `assets/food/` | four dish photos |
| `assets/fonts/` | Merriweather 900, Inter 400/600/700 |

## Look
| Token | Value | Use |
|---|---|---|
| `--or` | `#E65410` | buttons, active states |
| `--or2` | `#FF8A3D` | glow, links on dark, focus ring |
| `--ink` | `#19120D` | text, dark sections |
| `--mute` | `#75665F` | secondary text |
| `--cream` | `#FDF6EE` | page background |
| `--line` | `#EFE2D6` | dividers |
| `--ok` | `#1E8E4A` | veg mark |

Hero background: plum (`#5A2440`) glow behind Genie, fading to ink. Headings use Merriweather 900, everything else Inter. Buttons and the search box are pills; cards use 20px corners.

## Sections
1. **Header.** Logo, Log in (`/login`), Sign up (`/signup`). Clear over the hero, solid cream after 30px of scroll.
2. **Hero.** Headline, one line of explanation, search box (type, or speak where the browser supports it), Start ordering (`/signup`). On the right, Genie with a dish bubble and four dish buttons around him.
3. **How it works.** Say it, Check it, Say yes. A preview panel stays in place and changes with the step you are reading.
4. **Popular dishes.** Four cards with photo, veg mark, price and "Log in to order". Tapping a photo scrolls up and Genie holds that dish.
5. **Your own AI assistant.** A sample conversation and the tools it calls. "View MCP setup" goes to `/connect`.
6. **Hungry?** Genie and "Create your account" (`/signup`).
7. **Footer.** Cities and the allergen note.

## Screen sizes
- Above 860px: two columns.
- 860px and below: Genie sits above the headline, the preview panel sticks above the steps, cards go two across.
- 520px and below: cards go one across.

## Rules
- The page calls no API and places no order. A typed wish is saved in `sessionStorage` under `wish`, then the visitor goes to `/login`.
- Dish names and prices are copied from your current page. The "about 30 min", "Home" and checks in the preview panel are sample data.
- The demo conversation shows `place_order` only after "yes". Keep that order.
- No ratings or order counts.

## Replace before shipping
- **Dish photos:** cropped from your screen recording (about 320px wide, soft on large or high-density screens). Copy your original images over `assets/food/*.webp`.
- **Routes:** `/login`, `/signup`, `/connect` are assumed. Check them against your router.
- **Voice and Hinglish copy:** remove it if the app does not support them. The mic only fills the search box, using the browser's speech recognition, which may send audio to the browser maker's service.
