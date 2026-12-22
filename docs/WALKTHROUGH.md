# Walkthrough preparation

## Why does the confirmation id live in code?
A prompt is a request to a model; it can be forgotten, argued with or overridden by injected text. The server stores a single-use, expiring confirmation bound to the user and the exact cart, and `place_order` consumes it in one transaction. So a wrong or manipulated model still cannot order something the preview did not show.

Likely follow-up: _"Can a model preview and place in one go?"_ Over external MCP, yes, and the client's approval prompt is the human check. In Genie, the consent gate requires an explicit yes in a later turn.

## How does the agent decide to ask or act?
It asks only when the answer would change the order and no default exists: no food signal, an unclear "it", or replacing a cart. Profile and budget are defaults, so it never asks for them. Acting wrongly is cheap because nothing is ordered before the preview. At most one question.

## One eval failure and what changed
_Fill in from your own run. Do not invent one._

| Field | Your answer |
|---|---|
| Intent | |
| Expected | |
| What happened (tool trace) | |
| Root cause | |
| Fix | |
| Before and after numbers | |

Likely places to look: budget stated in words or Hinglish; "no peanuts" lost after a swap; ETA filter using restaurant prep time while the cart's longest dish is slower; agent asking when it should act.

## Demo script (3 minutes)
1. Sign up, set veg and peanut.
2. "Something spicy under ₹300 in 30 minutes." Show the tool trace and cart.
3. "Make it two", then "yes". Show live tracking.
4. Try adding a peanut dish: blocked.
5. Same order from Claude Desktop or Cursor.
6. One voice order in Hinglish.

Be ready to say which parts an AI assistant wrote and to explain any file.
