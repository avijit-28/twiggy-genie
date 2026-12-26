# Log in and sign up

`login.html` and `signup.html`. Both use `styles.css` (tokens, fonts, buttons), plus `auth.css` and `auth.js`.

## Layout
Genie on the plum panel (left, or on top at 860px and below), the form on cream. One column of fields, one main button, a link to the other page.

## Fields
| Page | Fields | Sends | On success |
|---|---|---|---|
| Log in | email, password | `POST /api/auth/login` `{email, password}` | `/` |
| Sign up | name, email, password (10 to 128) | `POST /api/auth/signup` `{name, email, password}` | `/onboarding` |

Requests are JSON with same-origin cookies. These match the planned API; check them against your server.

## Genie
| Moment | Pose | He says |
|---|---|---|
| Page opens | holding a dish | "Good to see you again." / "Hello! I am Genie." |
| Name field | dish | "Nice to meet you, <name>!" |
| Email field | dish | "Where can I find you?" |
| Password hidden | hands over eyes | "I am not looking." |
| Password shown | peeking | "Just a little peek…" |
| Error | dish | "Hmm, that did not work." |
| Success | dish | "Welcome back!" / "Your wish is my command!" |

## Animation
| What | Timing |
|---|---|
| Form parts rise in one after another | 0.6s, 0.06s apart |
| Field label floats up on focus | 0.2s |
| Pose change with smoke puff | 0.6s |
| Speech bubble pops | 0.45s |
| Password length bar | 0.3s |
| Card shakes on error | 0.4s |
| Spinner while sending, then a green button | 1.1s before moving on |
| Cross-fade between the two pages | in browsers that support view transitions |

All of it stops under "reduce motion".

## States and messages
- Missing or invalid field: message under the fields, that field is focused.
- Login refused: "Email or password is wrong." The same text for an unknown email, so accounts cannot be guessed.
- Signup refused: a general message.
- 429: "Too many tries. Wait a few minutes and try again."
- Server unreachable: says so. Opening the files directly always ends here, because there is no server.

## Server must still do
The page checks are for convenience only. Validate on the server, hash passwords (argon2id), set the `__Host-session` cookie, rate limit, and check the request origin. With JavaScript off the form posts form-encoded data, which a JSON-only server should refuse.

## Not included
Forgot password and social login: the planned API has neither.
