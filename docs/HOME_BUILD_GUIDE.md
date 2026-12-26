# Home page: build guide

How the logged-in Twiggy Genie home page is built and how it behaves. It was redesigned from a screen recording of the current page at `localhost:3000`. If this file and the code differ, the code is right; fix this file.

## 1. Files
| File | Role |
|---|---|
| `index.html` | structure and fixed copy |
| `styles.css` | fonts, tokens, layout, animation |
| `data.js` | sample data (`window.DATA`); replace with API calls |
| `home.js` | rendering and behaviour |
| `assets/` | Genie poses, dish photos, fonts |

Plain HTML, CSS and JavaScript. No framework, build, CDN, inline script or style attribute. Open `index.html` to preview.

## 2. Design
`--or #E65410`, `--or2 #FF8A3D`, `--ink #19120D`, `--mute #75665F`, `--cream #FDF6EE`, `--line #EFE2D6`, `--ok #1E8E4A`. Hero: plum glow (`#5A2440`) fading to ink. Headings Merriweather 900, text Inter. Pills for buttons and filters, 18px cards. Easing `cubic-bezier(.2,.8,.2,1)`.

## 3. Layout
| Part | Content |
|---|---|
| Nav (sticky) | logo; Home, Genie, Orders, Profile, Connect; search; amount; cart with count |
| Hero | time-of-day tag, "What are you craving today?", wish box with mic, "Order now", "Chat with Genie", Genie |
| Best sellers | "Your usual" with Reorder; 4 dish cards with Add |
| Restaurants | rounded sheet: filters, sort, result count, card grid |
| Floating | "Ask Genie" and "Back to top", shown after the hero leaves the screen |

Breakpoints: 1080px hides the nav search. 920px turns the links into bottom tabs, puts Genie above the text, two card columns, filters behind a button. 560px one column.

The amount chip shows `₹1000` as in the recording. Decide what it means (budget or wallet) and label it.

## 4. Behaviour
| Feature | Rule |
|---|---|
| Add | button becomes a − / + stepper, photo flies to the cart, count bumps, toast. Under reduced motion no flight |
| Reorder | adds both usual items; never places an order |
| Genie | hovering a best seller changes his dish and speech |
| Filters | one value per group; groups combine with AND; click again to remove |
| Price | cheapest dish below the value |
| Delivery | `eta` below the value |
| Sort | relevance, rating, delivery time, price; closed restaurants always last |
| Search | name or cuisine |
| Empty | Genie and "No restaurant matches these filters. Remove one and try again." |
| Wish box | saves `sessionStorage.wish`, opens `/genie` |
| Mic | only if the browser supports it; fills the box, sends nothing |
| Greeting | before 11 breakfast, before 16 lunch, before 19 snack, else dinner |

## 5. Animation
| Effect | Values |
|---|---|
| Headline words | 0.7s, 0.08s apart |
| Genie | summon 1.2s; float 12px over 5s; leans towards the mouse; smoke puff on dish change |
| Sparks | 40 canvas dots, paused off screen |
| Nav underline | slides to the hovered link, 0.35s |
| Cards | reveal on scroll; tilt up to 3.5 degrees; photo zoom 1.1 |
| Fly to cart | 0.75s arc |
| Filter and sort | cards glide to new places (0.45s), new ones scale in |
| Buttons | lift and shine |

All motion stops under reduced motion.

## 6. Connecting the real app
| Need | API (planned) |
|---|---|
| restaurants | `GET /api/restaurants?q&cuisine&veg&max_price&min_rating&max_eta&open_now` |
| dishes and allowed flag | `GET /api/restaurants/:id/menu` |
| cart | `GET /api/cart`, `POST /api/cart/items {dish_id, quantity, mode}` |
| profile, budget | `GET /api/me/profile` |

- The cart here lives in memory only and resets on reload. Make Add call the server, and show the server's refusal (diet, allergen, other restaurant).
- There is no planned endpoint for "best sellers" or "your usual"; add them or drop the sections.
- There is no spice filter in the planned API, and `spice` in `data.js` is invented. Add it to the API or remove the filter.
- Routes linked but not included: `/genie`, `/orders`, `/profile`, `/connect`, `/cart`, `/restaurants/:id`.
- Build DOM with `textContent` (see `el()`), never `innerHTML`, for names from the database.
- In React: keep `active` filters and cart in state, key cards by id, and clear observers and timers on unmount.

## 7. Check these in the current app
Seen in the recording, and carried into the sample data:
1. **Photos do not match names.** "Rasmalai" shows biryani, "Medu Vada" shows a dosa, "Rogan Josh" shows dal. Each dish needs its own photo, or a neutral placeholder.
2. **Diet rule.** "Rogan Josh" (non-veg) is a best seller while the page says diet filters stay on. Confirm the profile allows it.
3. **Cart mixing.** Best sellers come from different restaurants. If your cart allows one restaurant only, Add and Reorder must say so.

## 8. Done when
- [ ] Every filter, sort and Clear gives the right count
- [ ] Add, +, − keep the cart count right
- [ ] 390px and 1440px: no sideways scroll, nothing hidden behind the tabs
- [ ] Keyboard can reach every control
- [ ] Reduce motion: all content visible and still
- [ ] No console errors

## Prompt for an LLM
> Read HOME_BUILD_GUIDE.md, then index.html, styles.css, data.js and home.js. Task: <your change>. Then go through section 8 and say what you could not test.
