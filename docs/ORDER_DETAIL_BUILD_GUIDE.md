# Order Detail / Tracking page: build guide

Route `/orders/:id`. Current component: `OrderDetailPage` in `apps/web/src/pages/OrderPages.tsx`. Redesigned from a screenshot of order `#316BAAC5`. If this file and the code differ, the code is right; fix this file.

## 1. Files
| File | Role |
|---|---|
| `order.html` | structure |
| `order.js` | status, timeline, map, bill, cancel, reorder |
| `shell.js` | header, helpers, demo storage, cart, dialog |
| `app-data.js` | sample data; replace with API calls |
| `styles.css`, `app.css` | design system; tracking styles are at the end of `app.css` |
| `assets/` | Genie poses, photos, fonts |

Plain HTML, CSS and JavaScript. Open `order.html` to preview. Try `order.html?id=49608FC0` for a cancelled order.

The header links to the other pages work once these files sit beside them (the `twiggy-app` folder).

## 2. Layout
| Part | Content |
|---|---|
| Back link | "All orders" |
| Status card | order number, state, restaurant, total, payment, date, Genie |
| Timeline | Placed, Accepted, Preparing, Out for delivery, Delivered, with times |
| Map | route, restaurant, home, rider, distance, Route, Live GPS, + and − |
| Bill | items, total, address, Reorder, Ask Genie |

Wide screens: status and timeline on the left, map and bill on the right. Small screens: one column.

## 3. Behaviour
| Feature | Rule |
|---|---|
| Ongoing order (demo) | moves one step every 8s; replace with server updates |
| Rider | at the restaurant until "Out for delivery", then moves to home |
| Cancel | only before Preparing; asks first; refunds the wallet if paid from it |
| Reorder | delivered orders with known items; fills the cart, places nothing |
| Other restaurant in cart | asks before replacing |
| Live GPS | follows the rider; does not read the customer's location |
| Unknown ID | "We could not find this order" |

The server must decide whether cancel and refund are allowed.

## 4. Map
The preview draws an illustrative map, not real streets. If Leaflet (`window.L`) is loaded before `order.js`, the page uses OpenStreetMap tiles.
- The Leaflet path is **not tested**.
- Its route is a sample line. Pass the order's real route and rider position in `leafletMap()`.
- Self-host Leaflet and its CSS, keep the OpenStreetMap credit, allow the tile host in `img-src`, and check the tile usage policy.

## 5. Connecting the real app
These routes are suggestions; check your server.

| Need | API |
|---|---|
| order, items, times, route | `GET /api/orders/:id` |
| live status and rider | server-sent events or polling |
| cancel | `POST /api/orders/:id/cancel` |
| reorder | `POST /api/orders/:id/reorder` |

In React: clear the timer, animation frame, map and listeners on unmount. Serving under `/orders/:id` needs root-absolute asset paths.

## 6. Check these in the current app
1. **Address is only "bengaluru".** The map then has no exact drop point. Ask for a full address or a map pin.
2. **All five steps within about a minute** (09:25 to 09:26 PM). Fine for test data; wrong for real orders.
3. **Live GPS on a delivered order.** Consider hiding it once delivered.

## 7. Done when
- [ ] Delivered, ongoing, cancelled and unknown orders look right
- [ ] Cancel disappears once Preparing starts
- [ ] Reorder never places an order
- [ ] 390px and 1440px: no sideways scroll, nothing behind the tabs
- [ ] Keyboard reaches every control
- [ ] Reduce motion: everything visible and still
- [ ] No console errors

## Prompt for an LLM
> Read ORDER_DETAIL_BUILD_GUIDE.md, then order.html, order.js, app-data.js and app.css. Task: <your change>. Then go through section 7 and say what you could not test.
