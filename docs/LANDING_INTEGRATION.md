# Adding this to your app

Show it at `/` when logged out; logged-in users get the home screen.

## Quickest way (static file)
1. Copy `styles.css`, `main.js` and `assets/` into your web app's `public/landing/`, and `index.html` as `public/landing/index.html`.
2. In `index.html`, point the three paths at `/landing/...`, and do the same for `url(assets/...)` paths if you move the CSS elsewhere. In `index.html` and `main.js`, change `assets/` to `/landing/assets/`.
3. Have the server send this file for `/` when there is no session cookie.

## As a React page
- Move the body of `index.html` into `Landing.tsx`: `class` becomes `className`, `viewBox` stays, self-close `img`, `input`, `rect`.
- Import `styles.css` only for this route, or prefix its rules. It styles `body`, `h1` and `.btn` globally and will clash with app styles.
- Run the code in `main.js` inside `useEffect`, and in the cleanup clear the timers, observers and listeners.
- Replace `location.href = '/login'` with your router's navigate.

## Security headers
No inline scripts or styles are in the HTML, so a strict `script-src 'self'` policy works. Fonts and images are served from your own origin.

## After login
Read `sessionStorage.getItem('wish')`, send it to Genie as the first message, then remove it. It must not add or place anything by itself.

## Check before release
- [ ] Original dish photos in place
- [ ] The three links open the right pages
- [ ] Looks right on a real phone
- [ ] Reduce motion turned on: all content visible
- [ ] Keyboard: every button reachable, focus ring visible
