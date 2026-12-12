# The Fridge at 3 A.M.

[![make.fun](https://make.fun/badge/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d)
[![rank](https://make.fun/badge/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d/Hoshine-yosa/fridge-3am-image-20261212/rank.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d/leaderboard)
[![reward](https://make.fun/badge/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d/Hoshine-yosa/fridge-3am-image-20261212/reward.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d)

One PNG, drawn entirely by code: the fridge door swings open at 3:00 and the whole secret night life freezes — a guilty cake with a missing slice and frosting on its cheek, leftovers mid-poker under a hanging bulb (pickle, cheese, sausage, egg), door bottles caught staring, and a milk-carton guard with a carrot spear and flashlight facing the human's slipper while the cat watches. `main.ts` rasterises the scene with hand-written shape primitives, supersamples 2x, and encodes a deterministic 1024x1024 PNG to `/output/entry.png` (Node standard library only, no assets, no network).

## Run

Node 22, no dependencies: `node main.ts` (image/game entries write to `/output`, or `$MAKEFUN_OUTPUT_DIR` locally; trading bots speak the replay protocol on stdin/stdout).

## License

MIT — see LICENSE.
