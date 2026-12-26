# Orders, Profile, Connect and Genie: build guide

How the four logged-in pages are built and how they behave. They were redesigned from a screen recording of the app at `localhost:3000` and follow the design of the Home page (`HOME_BUILD_GUIDE.md`). If this file and the code differ, the code is right; fix this file.

## 1. Files
| File | Role |
|---|---|
| `orders.html` + `orders.js` | order history, filters, details, tracking, reorder |
| `profile.html` + `profile.js` | diet, allergies, budget, city, address, wallet |
| `connect.html` + `connect.js` | MCP endpoint, tokens, client setup, tool list |
| `genie.html` + `genie.js` | chat, live cart, review and place |
| `shell.js` | header, helpers, demo storage, cart, dialog (load before the page script) |
| `app-data.js` | sample data (`window.APP`); replace with API calls |
| `app.css` | styles for these four pages (load after `styles.css`) |
| `styles.css`, `assets/` | shared with Home; `styles.css` is unchanged |
| `index.html`, `home.js`, `data.js` | Home. One line added to `home.js`: it reads `?q=` from the header search |

Plain HTML, CSS and JavaScript. No framework, build, CDN, inline script or style attribute. Preview by opening any `.html` file.

## 2. Design
Tokens, fonts, buttons, chips and easing come from `styles.css`. Added here:
- **Band**: plum-to-ink header with a floating Genie (Orders, Connect).
- **Panel**: white, 1px `--line` border, 18px radius.
- **Badges**: green delivered or read only, amber ongoing or cart, red cancelled or money.
- **Dialog**: native `<dialog>`; Escape, backdrop and × close it.
- Breakpoints: 920px one column and bottom tabs; 560px compact rows.

## 3. Rules that must not break
1. An order is placed only after **Yes, place order**. Reorder, the usual, a wish from Home and voice never place one.
2. One restaurant per cart. Ask before clearing it.
3. Database and user text goes in with `textContent` only (`el()`).
4. A full token is shown once and is never stored in the browser.
5. The wallet shows `…` until its balance has loaded, never `₹0`.
6. Under reduced motion, everything is visible and still.

## 4. Pages
### 4.1 Orders
| Part | Behaviour |
|---|---|
| Summary | total, ongoing, delivered, counted from the list |
| Tabs | All, Ongoing, Delivered, Cancelled (new) |
| Search | header box filters by restaurant or order ID |
| List | grouped by date, 6 at a time, **Show more**. Replaces the scroll box inside the page |
| Row button | ongoing: Track. delivered: Reorder and Details. cancelled: Details |
| Details | items when known, total, five-step track: Placed, Accepted, Preparing, Out for delivery, Delivered |
| Reorder | with items: fills the cart. Without: opens Genie with the request |
| Empty | Genie and **Ask Genie to order** |

### 4.2 Profile
- Left (sticky): identity card, sign out, links to Home and Orders.
- **Food preferences**: one diet; any number of allergies, plus custom ones; budget (number and slider); city; address; current location.
- **Save preferences** is off until something changes. Leaving with unsaved changes warns.
- Current location fills coordinates only. Add reverse geocoding for a street address.
- **Wallet**: balance, top-up with a confirm dialog, recent activity.

### 4.3 Connect
Three steps: copy endpoint (`<origin>/mcp`), create or revoke a token, copy the setup for Claude Code, Cursor or another client. Tool list on the right, each tool opens to a short description and a permission badge. Check the descriptions and the client commands against your server and the clients' current docs. "MCP server online" is fixed text; connect it to a health check.

### 4.4 Genie
| Part | Behaviour |
|---|---|
| Messages | user right, Genie left, typing dots; dish suggestions have **Add** |
| Suggestions | usual order and two example wishes |
| Composer | Enter sends; mic only if supported (`en-IN`); **Auto-send voice** sends what was heard |
| Sound | off by default; reads Genie's replies aloud |
| New chat | clears messages, keeps the cart |
| Live cart | − / +, total, budget bar, **Review order**. On phones it folds into one bar |
| Review | items, total, address, payment, over-budget warning, then **Yes, place order** |
| Wish | `sessionStorage.wish` from Home is sent as the first message, then removed |

`reply()` in `genie.js` is a **scripted demo**: keywords, a budget, "make it two", "usual", "checkout". Replace it with your agent.

The demo checks diet and the listed allergies only for suggestions. It suggests nothing for Jain or a custom allergy, and it does not check the usual order or a reorder. The server must check all of these.

## 5. Demo storage
`sessionStorage` keys `tg.cart`, `tg.profile`, `tg.wallet`, `tg.placed`, `tg.chat`, `tg.tokens`, `tg.wish` keep the four pages in step for one tab. Remove them when the server is connected. Home still keeps its own cart in memory, so a dish added on Home does not show on these pages yet.

## 6. Connecting the real app
Routes marked *planned* are listed in the Home guide. The others are suggestions; check your server.

| Need | API |
|---|---|
| cart | `GET /api/cart`, `POST /api/cart/items {dish_id, quantity, mode}` (planned) |
| profile, budget | `GET /api/me/profile` (planned); `PUT` to save (suggested) |
| orders | `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/reorder` (suggested) |
| preview, place | `POST /api/orders/preview`, `POST /api/orders` with the approved preview ID (suggested) |
| wallet | `GET /api/wallet`, `POST /api/wallet/topup` through a payment provider (suggested) |
| tokens | `GET`, `POST`, `DELETE /api/tokens`; store only a hash (suggested) |
| chat | `POST /api/genie/messages`, streamed (suggested) |
| sign out | `POST /api/auth/logout` (suggested) |

The server must check diet, allergens, budget, price, wallet balance and order approval itself. The checks in the page are only for convenience. The demo total has no delivery fee or tax.

## 7. Animation
| Effect | Values |
|---|---|
| Order rows, chat messages | rise and fade, 0.5s and 0.35s; rows 60ms apart |
| Band Genie | float 12px over 5s |
| Track, mic | pulsing ring |
| Wallet balance | counts to the new value in 0.6s |
| Dialog, new token | pop, 0.35s and 0.45s |
| Nav underline, hover lift | 0.35s, 0.25s |

## 8. Seen in the recording: check these
1. **Delivered but PENDING.** Many delivered orders, and one cancelled, show payment PENDING. Is that cash on delivery, or is payment status not updating?
2. **Wallet ₹0 then ₹1000.** Probably the loading state. Confirm.
3. **₹1000 in the header.** It is both the budget and the wallet balance in the recording. It is labelled **Wallet** here; change it if it means budget.
4. **Photos do not match restaurants** (same as Home). Use real photos or a neutral placeholder.
5. **Masala dosa and coffee under ₹250** found nothing. Check whether your menu has coffee and whether Genie can offer the dosa alone.

## 9. Sample data
Name, email and address are placeholders. Three of the 13 orders were not visible in the recording and are named "Sample Restaurant". Order items, the demo menu and its allergens are invented.

## 10. Done when
- [ ] Each tab shows the right count; search and Show more work
- [ ] Reorder, usual and voice never place an order
- [ ] A dish from a second restaurant asks before clearing the cart
- [ ] An allergy saved in Profile removes those dishes from Genie
- [ ] Token appears once; Revoke removes it
- [ ] 390px and 1440px: no sideways scroll, composer above the tabs
- [ ] Keyboard reaches every control
- [ ] Reduce motion: everything visible and still
- [ ] No console errors

## Prompt for an LLM
> Read APP_PAGES_BUILD_GUIDE.md, then shell.js, app-data.js, app.css and the page you are changing. Keep the rules in section 3. Task: <your change>. Then go through section 10 and say what you could not test.
