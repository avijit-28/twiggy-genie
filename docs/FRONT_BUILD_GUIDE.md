# Twiggy Genie front pages: build guide

Read this whole file before changing anything. It describes what to build, how it behaves and how to check it. If this file and the code disagree, the code is the current truth; fix this file.

## 1. The product
Twiggy Genie is a food-ordering app with a chat agent ("Genie"), also reachable from any MCP client. These are its three logged-out pages.

| Page | File | App route | Job |
|---|---|---|---|
| Landing | `index.html` | `/` when logged out | explain the app, get a sign up |
| Log in | `login.html` | `/login` | email and password |
| Sign up | `signup.html` | `/signup` | create an account |

Stack: plain HTML, CSS and JavaScript. No framework, no build step, no CDN, no inline script or style.

## 2. Rules that must not break
1. The landing page calls no API and places no order.
2. A typed wish is stored in `sessionStorage` key `wish`, then the visitor goes to login. It is shown there, never auto-ordered.
3. In any sample conversation, `place_order` happens only after the user says "yes".
4. No invented ratings, order counts or reviews.
5. Login failures use one message for unknown email and wrong password.
6. User text is written with `textContent`, never `innerHTML`.
7. Under `prefers-reduced-motion: reduce`, all content is visible and nothing moves.
8. No horizontal scroll at 390px width.

## 3. Files
```
index.html  login.html  signup.html
styles.css        tokens, fonts, buttons, landing layout (all pages load it)
auth.css          login and signup only
main.js           landing behaviour
auth.js           login and signup behaviour
assets/genie/     biryani paneer dosa dal cover peek  (.webp, transparent, same size)
assets/food/      paneer dosa biryani dal (.webp photos)
assets/fonts/     Merriweather 900, Inter 400/600/700 (latin, latin-ext)
tools/            Blender and Python scripts that make the Genie images
LANDING.md ANIMATIONS.md AUTH.md INTEGRATION.md   detail docs
```

## 4. Design system
Colours: `--or #E65410` (buttons), `--or2 #FF8A3D` (glow, links on dark, focus), `--ink #19120D`, `--mute #75665F`, `--cream #FDF6EE`, `--line #EFE2D6`, `--ok #1E8E4A`, error `#B3261E`, plum glow `#5A2440` / `#2A1220`.

Type: `MW` (Merriweather 900) for headings and logo, `IN` (Inter) for the rest.

Shape: pill buttons and search box, 16px inputs, 20px cards, 32px preview panel.

Easing: `--ease: cubic-bezier(.2,.8,.2,1)`. Breakpoints: 860px (one column), 520px (one card per row).

Logo: "Twiggy" then "Genie" in orange.

## 5. Landing page, top to bottom
| Part | Content and behaviour | Hooks |
|---|---|---|
| Header | fixed; clear over hero, solid cream after 30px scroll | `#nav.solid` |
| Hero | headline "Tell Genie what you want to eat"; search with mic and submit; "Start ordering" | `#headline`, `#wishForm`, `#wish`, `#mic` |
| Genie stage | four stacked poses, one visible; bubble with photo, name, price; four round dish buttons | `#stage`, `.pose[data-dish]`, `.orb[data-pick]`, `#bubble`, `#thumb`, `#puff` |
| How it works | Say it, Check it, Say yes; sticky panel shows a scene per step | `.step[data-step]`, `#screen[data-step]`, `.s0 .s1 .s2` |
| Popular dishes | 4 cards; photo tap shows that dish on Genie; "Log in to order" | `[data-show]` |
| Own assistant | sample chat, 4 tool chips, "View MCP setup" to `/connect` | `#term`, `#tools` |
| Closing | Genie, "Hungry?", "Create your account" | `.end` |
| Footer | "ordering in 6 cities" and allergen note | |

Dishes (`DISHES` in `main.js`): `biryani` Veg Biryani 279, `paneer` Paneer Butter Masala 249, `dosa` Masala Dosa 199, `dal` Dal Makhani 199. These are sample values; a real build should take them from the database.

Dish swap: `hold(id)` shows the pose, marks the button, updates the bubble and replays the puff. It rotates every 3.5s until the visitor picks one.

## 6. Log in and sign up
Two columns: Genie on plum (`.side`), form on cream (`.panel`). On small screens Genie is on top. `body[data-mode]` is `login` or `signup`.

| | Log in | Sign up |
|---|---|---|
| Heading | Welcome back | Make your first wish |
| Fields | email, password | name, email, password (10 to 128) |
| Request | `POST /api/auth/login` | `POST /api/auth/signup` |
| JSON body | `{email, password}` | `{name, email, password}` |
| Success goes to | `/` | `/onboarding` |

Genie state machine (`setPose`, `say` in `auth.js`):

| Event | Pose | Speech |
|---|---|---|
| name focus / typing | idle | What should I call you? / Nice to meet you, {first}! |
| email focus | idle | Where can I find you? |
| password focus or toggle, hidden | cover | I am not looking. |
| password focus or toggle, shown | peek | Just a little peek… |
| leaving the form | idle | unchanged |
| error | idle | Hmm, that did not work. |
| success | happy | Welcome back! / Your wish is my command! |

Submit flow: check fields in the browser, disable button and show spinner, send with `credentials: 'same-origin'`.
- 2xx: green button, happy pose, redirect after 1.1s.
- 429: "Too many tries. Wait a few minutes and try again."
- other 4xx: login "Email or password is wrong."; signup "Could not create the account…"
- 5xx: "Something went wrong on our side. Try again."
- network failure: "Could not reach the server…"

## 7. Animation
The full table with timings is in `ANIMATIONS.md` (landing) and `AUTH.md` (login, signup). Use CSS for loops and entrances, `IntersectionObserver` for scroll effects, canvas for sparks. Pause moving buttons on hover.

## 8. Server contract
Needed by these pages: the two auth routes, a session cookie (`__Host-session; HttpOnly; Secure; SameSite=Lax`), server-side validation, argon2id hashing, rate limits and an Origin check. Also routes `/onboarding` and `/connect`, which these pages link to but do not include.

## 9. Genie images
Genie: saffron turban with green jewel and white plume, curled moustache, maroon waistcoat, gold jewellery, orange smoke tail from a brass lamp. He is an original character; keep him that way.

Made with Blender 5.3 as a Python module (`pip install bpy`, needs Python 3.13) and Pillow. Run inside `tools/`:
```bash
mkdir -p renders
python3 genie.py -- .        # builds genie.blend and genie.glb
python3 render_set.py        # biryani, curry, dosa, samosa renders
python3 render_dal.py        # dal render
python3 render_pose.py       # cover and peek renders
python3 export_assets.py     # crops to ../assets/genie/*.webp
```
Rendering is slow on CPU (roughly a minute per image, so allow well over 10 minutes). The script paths were made relative after the images were rendered and have not been re-run since.

All poses must use the same camera and crop box, or Genie jumps when the pose changes.

## 10. How to make changes
| Task | Do |
|---|---|
| Change a colour | edit `:root` in `styles.css` |
| Change copy | edit the HTML; Genie's lines are in `auth.js` |
| Add a dish | render the pose, add the photo, `<img class="pose">`, `.orb` button and `DISHES` entry |
| Move to React | follow `INTEGRATION.md`; clear timers and observers in effect cleanup |
| Use real API names | change the form `action` and the body in `auth.js` |

## 11. Done when
- [ ] All three pages load with no console errors
- [ ] Every dish button swaps Genie, bubble and price
- [ ] Password hidden: eyes covered. Shown: peeking
- [ ] Wrong password, 429 and offline each show their message
- [ ] No password ever appears in the URL
- [ ] 390px and 1440px both look right, no sideways scroll
- [ ] Reduce motion and keyboard-only both work

## 12. Known gaps
- Food photos were cropped from a screen recording and are soft. Replace `assets/food/*.webp` with originals.
- Pages were tested with a faked API, not the real server.
- No forgot password or social login.

## Prompt to give an LLM
> Read BUILD_GUIDE.md, then the files it lists. Keep the rules in section 2. Task: <what you want>. Before saying you are done, check section 11 and tell me which items you could not test.
