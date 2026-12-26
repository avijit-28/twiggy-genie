# Animations

All motion stops when the visitor has "reduce motion" turned on, and the content shows in its final state.

| Where | What happens | Timing | Code |
|---|---|---|---|
| Headline | words rise and sharpen one by one | 0.8s each, 0.07s apart | `@keyframes word`, `main.js` headline block |
| Genie entrance | pours up out of the lamp | 1.3s, once | `@keyframes summon` |
| Genie idle | floats 14px; glow behind him breathes | 5s / 4s loop | `float`, `breathe` |
| Genie pointer | leans towards the mouse | follows, 0.4s ease | `--px`, `--py` on `#stage` |
| Dish swap | smoke puff, cross-fade, bubble pops | every 3.5s until the visitor picks; 0.6s | `hold()`, `puff`, `pop` |
| Dish buttons | bob; pause on hover so they are easy to click | 4s loop | `bob` |
| Spice sparks | 60 dots drift up; paused when the hero is off screen | continuous | `#spice` canvas |
| Search box | types example wishes; stops while in use | 55ms per letter | `type()` |
| Buttons | lift, shine sweep; big ones pull towards the mouse | 0.25s to 0.6s | `.btn`, `.magnet` |
| Scroll reveal | headings and cards rise into view | 0.7s, cards 0.08s apart | `.reveal` |
| How it works | current step brightens; panel scene slides in | 0.55s | `.scene`, `data-step` |
| Tracking list | first three stages light up | 0.4s, 1.1s, 1.8s | `lit`, `dot` |
| Dish cards | tilt with the mouse; photo zooms | up to 4.5 degrees; 0.6s | `--rx`, `--ry` |
| Assistant demo | tool calls and lines appear in order | about 4.6s, once | `#term`, `#tools` |

Easing for most movement: `cubic-bezier(.2,.8,.2,1)`.

## Changing things
- Auto-swap speed: `3500` in `main.js`.
- Number of sparks: `length: 60`.
- Calmer page: remove `class="magnet"`, the `#spice` canvas, or the `.card` tilt block.

## Add another dish
1. Render Genie holding it in the same pose and size; save as `assets/genie/<id>.webp`.
2. Add `assets/food/<id>.webp`.
3. Add an `<img class="pose">`, a `.orb` button and an entry in `DISHES`.
