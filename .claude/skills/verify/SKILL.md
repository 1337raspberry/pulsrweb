---
name: verify
description: See a change to pulsr working in the running page - open the look it touches, on both backends and both palettes, and read the console. Use after changing anything that draws (a look, a scene, a filter, the stage) or the page's controls, and before saying such a change works; the tests draw nothing.
---

# Verify a change in the running page

The tests check arithmetic and data only. Anything that draws is checked here.

## Start the page

- `npm run dev` serves the page on http://localhost:8137 (strict port: if it is taken, a
  server is already running, so use it).
- For frame cost or look-change hitches use a frozen build instead: `npm run build`, then
  `npm run preview` on http://localhost:8138. The dev server's unbundled modules and hot
  updates make its timings meaningless.

## Open what changed

- The page opens on a cover. `window.pulsr.toLive('test')` in the console switches to the live
  view, on a made-up signal with no sound. A test signal with beats starts from diagnostics:
  D, then "test signal".
- Open a look by its link: the settings go after `#`, as in a copied link, such as
  `http://localhost:8137/#preset=bathtime&backdrop=nebula&filter=storm`. The presets, and
  every value a setting takes, are in the README's control table.
- `?webgl` before the `#` forces the WebGL 2 fallback:
  `http://localhost:8137/?webgl#preset=bathtime`. `window.pulsr.stage.backend` says which one
  is drawing.

## What to check

1. The changed look on WebGPU, then the same link with `?webgl`. Both have to work.
2. A dark and a light palette (`T` steps through the palettes): every look is written for both,
   and the light one is usually ink on paper.
3. The console after each load: shader compile errors and WebGPU validation errors show there
   and nowhere else, and a failed material is often simply not drawn.
4. One thing that should not have changed: the look as it was before, or another scene that
   shares the edited helper.
5. For a change to the desk or output mode, `npm run desktop:dev` (with `npm run dev`
   running) opens the app on the dev server; output mode is shift+O.

Report what was opened (the links), on which backends, and what the console said. Show a
screenshot when the change is visual.

## Traps

- After a hot update, `await import('/src/...')` in the console loads a second copy of the
  module, not the one the page runs: reach the page through `window.pulsr`, or reload first.
- Close the desktop app and any other page drawing pulsr before judging smoothness: they share
  the GPU.
