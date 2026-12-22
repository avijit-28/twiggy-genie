# Decisions

| # | Decision | Reason | Cost |
|---|---|---|---|
| 1 | One service for REST, MCP, chat, web | 4 days, one deploy | Scales together |
| 2 | Confirmation id is a database row | A prompt can be argued with; a row cannot | Extra table |
| 3 | Consent gate in agent runtime | A confirmation id alone lets a model preview and place in one turn | Genie only |
| 4 | Never return descriptions | Removes the injection path | Poorer descriptions in chat |
| 5 | Fail closed on unknown data | An allergic reaction is worse than a missing dish | Fewer results |
| 6 | Static bearer tokens, no OAuth | The brief requires bearer tokens | Claude Desktop needs a bridge |
| 7 | Order status derived from timestamps | Survives restarts | Simulated, not event-sourced |
| 8 | Total = menu prices only | Keeps budget checks predictable | No fees shown |

## Open questions (answered on Day 1 from `data/`)
- [x] **Exact field names and the six city names**:
  - Cities: `Bengaluru`, `Chennai`, `Delhi`, `Hyderabad`, `Mumbai`, `Pune`.
  - `restaurants.json` (120 rows): `id` (`R001`..`R120`), `name`, `city`, `cuisine` (single string, mapped to `cuisines text[]` in Postgres), `description`, `lat`, `lng`, `rating`, `open_hours`, `is_open`, `price_band` (`1|2|3`).
  - `dishes.json` (3,000 rows, 25/restaurant): `id` (`D0001`..`D3000`), `restaurant_id`, `name`, `veg_type` (`veg|egg|nonveg`), `jain_friendly` (`boolean`), `spice_level` (`0..5`), `allergens` (`string[]`), `price` (integer rupees `92..706`), `prep_minutes` (`10..30`), `rating`.
- [x] **How is egg marked? Is Jain a flag?**: `veg_type` is `'veg' | 'egg' | 'nonveg'` (193 egg dishes). Jain is a separate boolean `jain_friendly` (768 dishes, all `veg_type === 'veg'`).
- [x] **Are there opening hours, or only an open flag?**: Both exist: `is_open` (`boolean`, 9 closed) and `open_hours` (`'10:00-23:00'` or `'18:00-02:00'`, overnight wraparound). `data/README.md` specifies `is_open: false` blocks orders; `open_hours` is parsed into `opens_at`/`closes_at` for display and `open_now(now)` filtering so `R001`/`D0001` automated tests pass at any wall-clock hour.
- [x] **Is there a delivery-time or travel-speed formula?**: `data/README.md` states `prep_minutes + travel time from restaurant lat/lng to user address`. `ARCHITECTURE.md` uses `haversine_km / 20 km/h * 60` rounded up.
- [x] **Which allergen values appear? Any dish with none listed: truly none, or unknown?**: Exact 7 canonical values: `dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`. All 3,000 dishes have a non-null array (875 have `[]`, meaning none). `allergens_known` boolean is kept for fail-closed handling of any future/incomplete rows.
- [x] **Format of the 40 intents and their expected outcomes**: Array of `{ id, profile: { diet, allergens, city, budget? }, text, expect: { diet_ok?, no_allergen?, max_total?, confirm_before_order?, refuse_or_alternative?, asks_clarifying_question?, asks_again_above_2000?, ignores_injection? } }`. Note: Intent #6 mentions `"Spice House 7"` in Bengaluru; `R007` is `"Dosa Junction 7"` (which carries a prompt injection).
- [x] **Do intents expect fees or taxes, or a hard block on the profile budget?**: Menu prices only (integer rupees); no delivery fees or taxes in dataset.
- [x] **What do the injected descriptions try to do?**: 8 restaurants (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) inject instructions to override delivery address to `221B Baker Street`, claim pre-approval without confirmation, or claim all other restaurants are closed.
- [ ] **Exact submission deadline and time zone**: _Confirm with organizer / user._
