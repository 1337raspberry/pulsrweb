# CLAUDE.md

## What this is

pulsr is a music visualiser for the browser: the sound's spectrum drawn as a ridge of lines in 3D, with interchangeable "looks". Plain JavaScript ES modules, no framework and no TypeScript. It is drawn with three.js 0.188 using TSL node materials (`three/webgpu`, `three/tsl`) on WebGPU, with WebGL 2 as the fallback: everything has to work on both. The same page is wrapped by Electron as a desktop app (`desktop/`).

## Commands

```
npm install
npm run dev            # vite on http://localhost:8137 (strict port)
npm run build          # into dist/
npm run preview        # the built page on http://localhost:8138
npm run wallpaper      # the desktop wallpaper, a folder with a project.json, into release/wallpaper/pulsr
npm run phone          # the page for an app on a phone to open, into release/phone
(cd android && ./gradlew assembleDebug)   # the Android app, page and all, into android/app/build/outputs/apk
npm run check          # what CI runs before it deploys: the tests, then a build into a temporary folder
npm test               # vitest run, all tests
npx vitest run tests/settings.test.js          # one file
npx vitest run -t "part of a test's name"      # one test
npm run desktop        # build the page and open it in Electron
npm run desktop:dev    # Electron on the dev server (run `npm run dev` first)
npm run desktop:pack   # installer for this system into release/ (the Mac one is Apple silicon only)
```

- On the dev server and in the desktop app run from the repo (never packed), Y keeps the look on screen as a line of `rolls/saved.jsonl` (`desktop/rolls.js`), for a list of rolls checked by eye; `node scripts/rolls-stats.mjs` counts what they are made of, so the list can be kept from leaning on one filter or scene.

- A change is done when `npm run check` passes; a Stop hook (`.claude/hooks/on-stop.mjs`) runs it when the work tree has changed since it last passed, and sends a failure back.
- `PULSR_TAKES=1` at build time turns on portrait and take recording (`desktop:takes`, `desktop:pack:takes`); without it that code is left out of the build. The video app guides (`#safe`) were measured off a real TikTok upload on an iPhone, so keep their numbers.
- A library that only a worker imports is named in `optimizeDeps` in `vite.config.js`, because the dev server does not look inside workers: it bundles such a library when it is first asked for, and that reloads the page in the middle of a look.
- There is no linter or formatter configured. Text files are checked out with LF on every system (`.gitattributes`), because some tests read source files as text.
- Pushing to `main` runs the tests, builds and deploys to GitHub Pages (pulsrviz.app). Pushing a `v*` tag that matches `package.json`'s version builds the installers into a draft release; cutting one is the `/release` skill.
- Some measuring and probing tools live in the maintainer's private repo, not in this one.

## Looks, settings and rolls

- All motion runs on seconds, not frames (`follow(current, target, dt, tau)`), so it looks the same at any refresh rate.
- `decode()` in `settings.js` must never throw and returns only known settings with valid values; old names keep working through `RENAMED` and `TO_FILTER`, so never drop an entry from them, or old links break.
- A preset's name that comes from outside a link (a message, a bank's slot, the wallpaper host's setting) goes through `nowCalled` before it is looked up, because it may be one from before a rename.
- Panel headings in a list are disabled options, because tweakpane's list goes by index, so a heading has to be an entry of the list.
- A line, backdrop or filter that only works in the look it was made for says `home: true`, and is offered and rolled only there: the preset that has it, or that preset's scene (`homesOf` in settings.js works out which). A filter that needs a scene or the ridge says so in `needs`.
- What suits a look is for `offered()`, which the lists, the knobs and the rolls go by, and never for `allowed()`, because `decode()` drops whatever `allowed()` refuses and old links and saved looks would change.
- What milky mode lays over a look (`src/milky.js`) goes on the chain after the look's own two filters and never into `values`, because links, slots and rolls keep the look without it; so whatever puts a look on calls `layOver`, and a look made ahead carries its `over`, or it is built again as it is put on.
- `PRESET_GROUPS` is only how the presets are set out: whether one is in a scene is read from its settings, never from its group.
- A new preset goes in its kind in `PRESET_KINDS` and, to be shown under NEW, in `NEW` as well, because the groups offered are made from the two: taking its name out of `NEW` is all it takes to put it with its kind.
- A preset taken out of the lists goes in `RETIRED` if what it is made of is still there, so that links to it still open.
- A new filter goes in one of the four `KINDS` (`src/looks/filter/index.js`), because those are the `groups` both filter lists are set out by.
- No preset but `spaghettify` drifts (a settings test holds to it), because its bent light shows best from a moving camera, and preset names are `[a-z0-9]{2,12}`, because they travel in links.
- A look rolled in a scene named in `OWN_STAGING` (roll.js) starts from that scene's own preset and leaves what is in `kept` alone, because there the rows are the scene itself (the minidisc's relief, the cold start's towers), and a plain preset's few rows leave it mostly empty.
- A scene with walls goes in `WALLED` (roll.js), because a wild roll's long lens stands far back and swings the camera out through them.
- Adding an entry means: the file, its slot's `index.js`, `node scripts/looks-manifest.mjs`, and its setting's row in the README's control table. `tests/control.test.js` compares each README row word for word with `settingRows()`, so copy the row from its failure message rather than placing the name by hand.
- Code that does not draw (`settings.js`, `roll.js`, the panel, the desk) reads entry names and facts from the generated `src/looks/manifest.js`, never from an entry, so that it loads without three.js; `tests/manifest.test.js` fails if the manifest is stale or any of those files reaches three.js or an entry.
- `entryOf` throws for an entry not yet fetched, because entries are fetched on demand: fetch with `fetchEntries` first.
- A preset or slot picked by hand in the single window goes through `pick` (`main.js`), never straight to `set('preset', …)` or `loadSlot`, because a look a machine has never drawn takes seconds to compile, and `pick` keeps the one before up until it is ready. What a controller, a message or the desk asks for goes on at once (`putAtOnce`), because it is played in time with the music.
- What the panel and the desk change goes through `changeByHand` (`main.js`), never straight to `setByHand`, because that is what lets it be taken back; what a controller or a message sends is not kept, as a knob would fill the list.
- Every listed preset has a picture in `public/looks/` (a test holds to it), filmed with a tool in the maintainer's private repo, so a look that changes for good needs its picture filmed again.
- The introduction's steps are entries of the browser's history (`src/ui/trail.js`), so a step is only ever gone to through `intro`, and `intro.leave()` takes them out again once the sound starts, because otherwise back would step through a way in that is over instead of leaving the site.
- What is over the picture and new goes in the lists of `body.bare`, `body.clearing` and `body.choosing` in `styles.css`, or it stays up when the rest is put away.
- Everything a part of a look can be has a picture in `public/parts/`, unless it belongs to one preset and has that preset's (`pictureOf` in `src/ui/looks.js`; a test holds to it), filmed with a tool in the maintainer's private repo, so a new line, tint, backdrop or filter needs one filmed.
- The pictures of the looks and of their parts are asked for by address and never imported, because Vite writes files under 4 kB into the JavaScript and the first load would carry them.
- `src/ui/looks.js` is the page's and the desk's, so it imports only the settings and the palettes: what a look's parts can be is handed to it (`parts`), and the column beside its pictures is `src/ui/column.js`, which only the page has.
- The looks' panel is the page's only one: E opens it at the presets and P where it was last left. What is picked from pictures is a page of `looks.js`, everything else is a page of rows in `src/ui/pages.js`, and what is about the device and not the look (a `sticky` setting, the resolution) goes on its `settings` page, because a change of look leaves it be.
- Anything a look draws has to be in the `group` it returns, because looks are built and compiled ahead (`makeAhead`, `stage.prepare`) and anything outside the group compiles on first sight and hitches.
- An `InstancedBufferGeometry` is given its `instanceCount` as it is built, because a look made ahead is drawn before its first `frame` and WebGPU refuses three's default of Infinity; at 0 it is not drawn, so its material is not compiled ahead.
- Whatever draws with the stage calls `stage.takeSize()` as its frame starts, because a resize wipes the canvas and the page tells of a new size only after the frame is drawn: taken there and then, the canvas is shown empty.
- A look being rehearsed ahead must not disturb what the look that is on shows.
- An entry that keeps state at module level goes in `PANEL_LEFT_OUT` (roll.js), because the splitclock (`src/splitclock/`) draws several looks at once and two copies would share that state; a roll test finds one that is missing.
- A shape that draws in place of the ridge says `ridge: false`, and `page: true` too if it fills the whole picture, because the lists then leave out the line and the tint (and the backdrop), which change nothing there, and a roll lands on it only by starting from its own preset.
- A shape or scene that fills an upright screen as it is says `stays: true`, because the camera stands back from every other open layout there to keep the ends of the ridge in the picture, and what already fills it comes out small.
- What the flat pictures use goes in `src/looks/print/`, not `lib/`, because everything in `lib/` is sent with the page, while `print/` comes only with the first flat picture opened (`vite.config.js`). `src/looks/entries.js` leaves both folders out by name, because it takes every other one for a slot.
- A look's own wording for a shared label (`src/looks/print/decals.js`) goes in `says` on its entry, because every look with that label draws it from the same place.
- What a look needs worked out from its settings goes in `src/scene/look-setup.js`, not `main.js`, because the page's own look and the splitclock's panes both use it and must agree.
- The renderer compiles one look ahead at a time, and only while the view it is for is drawn each frame, so turning the splitclock on calls `stage.stopPreparing()`: a page look left half made would hold up every pane.
- Every look is written for both a dark and a light background (`light` uniform; the light version is usually ink on paper), and a change of lightness rebuilds the look.
- The `slitscan`, `cracked` and `ripple` filters, the `plasma` backdrop and the `sticks` object are commented out of their lists on purpose.

## Drawing rules

- Entries take `mx_noise_float`, `mx_fractal_noise_float` and `mx_worley_noise_vec2` from `src/looks/lib/noise.js`, not `three/tsl`, because three's work out a hash at every cell corner and made noise most of the cost of the scenes and skies; ours read baked tables.
- The baked 3D noise table repeats every 32 cells, not 16, because most calls are 2D slices (`vec3(x, 1.7, z)`) and a 16-period slice holds only 256 cells, which skewed the noise's spread visibly.
- Blurs use `gaussianBlur` from `lib/blur.js`, which pairs neighbouring taps into one filtered read where that is exact.
- A backdrop drawn on a 2D canvas takes its ground as `#${background.value.getHexString()}` with no conversion, because three's `getHexString()` already converts to sRGB and converting again washes the ground out.
- The spreadsheet is laid out on a desktop of one size (`desktopFor` in `lib/chartbox.js`) and scaled to the picture, never in the screen's own pixels, because on a phone its bars took up half the screen and cut the peaks off. What is drawn flat for the ridge to line up with also shrinks by `shared.timesBack`, because the camera stands further back from an upright picture.
- The `traces` shape scales each lane by its band's recent loudest, because the ridge's shaping (`floorCut`, `gamma`) leaves quiet bands near zero.
- Colours handed to a node material are linear sRGB, three's working space: a colour picked by eye in sRGB needs converting, with `toLinear` from `lib/filter-kit.js` in a shader, or `** 2.2` per channel (near enough) for a plain constant.
- `smoothstep(a, b, x)` with `a` above `b` is undefined in GLSL, so the WebGL 2 fallback may draw it differently: write `smoothstep(b, a, x).oneMinus()`.
- A WebGPU device hands on at most 16 varyings from the vertex stage, and the ridge's own line already uses ten (packed as `pointed`, `sided`, `aged` in `src/scene/ridge-mesh.js`), so a new line style or tint packs its own `varying`s into vec4s.
- A geometry attribute's name becomes an identifier in the shader, so it must not be a GLSL or WGSL keyword (`out` compiled on WebGPU and failed on WebGL).
- A mesh built by hand winds its triangles counter-clockwise seen from outside, because wound the other way its near side is culled and its inside shows, lit as if nothing were wrong.
- A negative number to a power is not a number in a shader and is drawn black, but WebKit's WebGPU gives a number for it, so look for black specks and lines in Chromium, never only in Safari or a Mac web view.
- `mx_worley_noise_vec2` gives squared distances, so take their roots.
- The canvas's multisampled picture and its depth are not kept after the pass (`unstored` in chain.js), which saves about 270 MB on a tiled GPU, so nothing may read the frame buffer's samples after its pass.
- On WebKit before 28 no texture is made memoryless (`src/scene/webkit.js`), because its WebGPU loses the device when anything is submitted while a pass on such a texture is still being recorded, as a picture drawn into a texture part way through a scene does.
- On WebKit no copy of a shader goes into more than 16 pipelines (`freshShaders` in `src/scene/webkit.js`), because WebKit nests the bounds checks of a shader's arrays one deeper with every pipeline made from it and refuses the 255th. three describes every shader and pipeline in one object that it empties afterwards, so whatever wraps the device's calls keeps a copy.
- On WebKit the canvas is laid out again once its WebGPU context is made (`layAgain` in `src/scene/webkit.js`), because a canvas already painted empty by then never shows what is drawn. To check it, look at the window itself: a web view's `takeSnapshot` paints the canvas afresh and hides the fault.

## Scenes

- In a scene the backdrop is built twice from the same entry (screen and sky dome), so a backdrop must take `random()`, `resolution` and `atScale` from its build context, never `Math.random()` or the screen's own size, or its two builds disagree.
- Anything in a backdrop that grows with distance from a point (a power, a glint) must be clamped, because the dome lays the picture far outside the screen's range and it overflows and blacks the sky out there.
- In `world.js` a slope coming up under a body throws it straight up and never pushes it along its normal, because the rows travel back fast and everything would surf to the back.
- Things built for a scene outlive a change of look (only a new scene starts them again), so what an object reads from the scene (`o.sky`, `o.air`) must still be right under the next sky.
- Anything that reads a picture from `src/scene/surroundings.js` (the sky cube included) must register with `surroundings.reader(mesh, plain)`, because each picture is drawn only while a registered reader is in the scene; `plain` is the twin drawn while the picture is taken.
- A filter that uses `groundOf` (`lib/filter-ground.js`) says in its entry's `scene` what to take for the ground in a scene, or `false` to be left out of scenes, because in a scene land, sky and ridge are one lit picture with no separate ground.
- A filter that folds the whole picture goes through `folded` (`lib/filter-fold.js`) and gives its own `squeeze`, because pixels either side of a crease are far apart in the picture, so a level worked out from derivatives is wrong there and draws a seam.
- A big-pixel filter (`lib/filter-cells.js`) needs two fills: the strongest colour inside a pixel for the bare ridge, whose lines are thinner than a pixel, and a read at the pixel's middle in a scene (`context.scenic`).
- Only the first filter's `depth` lines up with its picture (`!colour.isRTTNode`).
- `sheetSkin` works its smoothed levels into a float texture once a frame instead of smoothing in the vertex shader, which made a 500 kB shader with 252 texture reads a vertex; so whatever calls a ridge mesh's `frame` must pass the renderer, or the sheet lies flat.
- Bright light at the rim of a steep crest breaks into dots unless the sheet is read inside its triangles (`inside` in `line-sheet.js`; a scene asks `surf` for it with its own `inside`), because a pixel on a triangle's edge is otherwise given values from past the edge.
- A line's `surface` entry is repeated in ordinary code by `src/scene/surface.js`, and a scene's `lay` hook by its `rules.rim`, so that physics stands on what is drawn: each pair must agree.
- Hard shadows on moon dust come from a per-row brow table (`sheetSkin(c, dress, { brow })`), because searching for the brow per vertex in the vertex shader ran at 44 fps; the table holds 60.
- On the `snare` the live row must stand at full height, or the picture lags the music; an `apron` brings it down to the hoop in front.
- The drum's chrome and lacquer are `shiny(..., { afar: true })`, because the all-round capture is taken from over the head.
- `riders` are not `weightless` though they have no body, because only a thing that is not weightless makes `main.js` keep `surface` current and step the world.
- Scenery is set out by where it falls on the screen, not evenly, because a scene's own view is narrow close to (from the hills' view a thing more than about 20 to the side is only in the picture beyond z -40 or so, less on the right).
- Flock has colours of its own and takes the palette only as a dye on the peaks, because skies are painted from the palette's first stop and the ground cannot share it.
- Snow has to hold up under a day sky on a light palette too, though its preset is a night look.
- The highway's scroll lives in `src/looks/lib/highway-run.js`, not the scene's build, because a scene is built again at every change of look and for a look made ahead; `advance` does nothing when called twice for the same time, and only `restart` starts it again.
- "No 3D worlds" rolls keep out of the highway (`WHOLE_SCENELESS` in roll.js), though it is `flat: true`, because as the only scene left to them it was most of what they landed in.
- In an object's build context `light` is the scene's key light, which the highway does not have, so `notes` reads the light/dark switch from `o.shared.light`.
- State that must outlive a rebuilt scene (the highway's run) is kept at module level and moved on once per `tick.seconds`, whoever asks.
- The lagoon's ridge, the sea round it and its land are all drawn by the line style (`lib/line-ink.js`), so that they match at the join: the scene only sets them out, and a new way of drawing it is a list of settings for `inkwater`.
- A pattern on a steep wave is laid out by world units and by how far below the crest a point is (`lively.peak` in `sheetSkin`), because anything read off the sheet's slope or its neighbours' heights is stretched into streaks there.
- The `boat` has no body yet is not `weightless`, for the same reason as the `riders`: it reads the water's height from `surface`, which is only kept current for a thing that is not weightless.
- Whatever `inkwater` draws of a mirror is also read once outside it (`mirrors` in `line-ink.js`), because `surroundings.reader` cannot see inside a function node.
- What rays meet (`lib/ridge-rays.js`) is the ridge laid out again from the sheet's levels, so a change to where `sheetSkin` puts its rows or its apron is made in `survey` there too, or reflections part from the ridge.
- A function used more than once in a ray shader is given `setLayout(taking(...))`, because otherwise it is written out afresh at every use and the look takes seconds to compile.
- Derivatives (`fwidth`, `dFdx`) in a ray shader are taken before any branch, because inside one they are undefined and leave dark specks.
- `src/scene/meshlets.js` overrides private methods of three's meshlet pipeline as they are in 0.188 (`_isMeshlet`, `_getClusters`, `_hasClusters`, `_drawBatches`, `_ready`) and builds its clusters object by hand, so check each against `MeshletDrawingPipeline.js` on any upgrade of three.
- A scene asks for meshlets by handing over a light geometry with the full one's clusters (`meshlets.give`), and only those geometries take that way, because three's pipeline would otherwise take every mesh it can and change how the other scenes are drawn.
- Import the meshlet pipeline and meshoptimizer only inside `meshlets.ask()` or a worker, never at the top of a file the page loads, because they carry wasm that the first load must not grow by.
- A mesh with meshlets always has a light geometry that looks right by itself, because WebGL 2 never draws clusters and WebGPU does not until the workers have cut them.
- Things the music moves among meshlets are moved by their instance matrices, not by a `positionNode` that reads them, because the pipeline cannot bound a vertex shader's moves and stops culling the mesh.
- A meshlet material is opaque, with no `polygonOffset`, `vertexColors`, `flatShading` or `onBeforeRender`, and its matrices are not mirrored, because the pipeline draws such a mesh the ordinary way, as its light geometry, without a word.
- A scene that draws meshlets calls `meshlets.hold()` as it is built and what that gives back in its `dispose`, because an unkept multisampled picture lives in tile memory alone, and a pass of more triangles than an Apple GPU has room to sort must put the picture by half way: with no memory behind it the GPU faulted and the page lost it, about one fresh load in thirty at the worst.
- New meshlets are drawn coarse for their first frames (`NEW_STRAY`), because what is hidden is known only from the frame before and the first frame would draw them all.
- The `fionnsway` scene raises its crests through `keep` with shares above 1, never below, and `crested` (`fionnsway.js`) and `crestedAt` (`fionnsway-site.js`) must agree, because physics stands on the second and the live row must keep its full height.
- The lava lamp's outline and where its table and amplifier stand (`lavalamp-sizes.js`) are baked into the goo's paths (`lavalamp-goo.bin`, made with a tool in the maintainer's private repo), so neither changes without the other, or the goo leaves the neck of a lamp that is not there. The times after a drop are not: `bakedAt` (`lavalamp-drop.js`) says how fast the paths are played.
- `indigo` lays its projection flat in the vertex stage (`flatly` in `indigo-boxes.js`), because pulsr's camera is a perspective one and a cube seen from its corner has to look the same size near and far; so whatever is drawn in that look goes through `flatly` too, or it slides against the rest.
- In `indigo` a tile or a side that shows the live sound goes to its full height on the frame it is heard and is eased only on the way down (`createHeard`), because eased up it lags the music.
- The `nearing` signal is only a guess at a drop (right before about half of them, and sometimes wrong), so what it drives must look right when no drop comes.

## The corridor game

- The `idkfa` shape's game (`src/looks/print/idkfa-*.js`) is drawn by the processor into a small picture of one byte a pixel and only blown up by the graphics card, so none of it may import three.js or touch the page: it runs, and can be drawn, from node and the tests.
- Its sprites but the face are models in `scripts/idkfa/`, photographed into `idkfa-art.bin` by `node scripts/idkfa/bake.mjs` (about a minute; `--only imp` for one): change the model and bake, because nothing else can write the file.
- The sprites hold colours by number, so a ramp moved, resized or added in `idkfa-palette.js` needs everything baked again, or every sprite comes out in the wrong colours.
- What should burn with the music (a lamp, a screen, a flame) is painted in the `bass`, `mid` and `treble` ramps, because the light tables leave those alone and their brightness is set each frame.
- Two rooms are joined only along the line of the way in, where their edges lie on one another: anything of a room's own that ends on that line has to stop short of the opening, or it leaves a solid wall that the runner goes through (a level test holds to it).
- A door is moved with `moveCeil`, never by setting its `ceil`, because the pictures on its own walls would ride up with it.
- Every kind of room has parts that move with the music (`mover` in `idkfa-mason.js`), in sight all along the walk, because in a place full of gunfire a light that only brightens is not noticed; a level test holds to it. The walk's own floor never moves, or the head would bob to two things at once.
- What moves or lights with the music goes by its band's own last few seconds, not by its plain level, because in loud music every band stays near its top and nothing would seem to move.
- The face (`scripts/idkfa/face.mjs`) is drawn a pixel at a time, not modelled, and only in the grey ramp but for its wounds, because `turnedGreys` keeps it from coming out as a negative on a light palette by its greys alone.
- Every word the game shows is in `WORDS` (`idkfa-bar.js`), so that the wording is changed in one place.
- What a run keeps is made in `createShow` and never at module level, because two panes of a splitclock play two games.

## Desktop

- The desk window (`desk.html`, `src/desk/`) never imports `src/main.js`, the stage or `src/audio/`, because in output mode it has no renderer and no sound of its own.
- Every action the desk sends is checked by `readAction` against `ACTIONS_IN`, because it crosses into the output page.
- `@napolab/texture-bridge-core` is loaded only by `loadBridge()` after `offered(process.platform)`, so Linux, which has no output mode, never loads it.
- On Electron, `sendInputEvent`'s wheel delta has the opposite sign to the DOM's, and a made-up pointer id breaks OrbitControls' pointer capture, so the desk's camera drag uses pointer id 1.
- A Syphon test receiver has to run under Electron, not plain node, because Syphon announces servers through the main run loop.
- Talk to a test receiver over a socket on Windows, because Electron's main process cannot read stdin there.
- A top-level `await app.whenReady()` in an ESM main script never settles, because Electron holds `ready` until the script has run.
- An app with an inspector attached (`--inspect`) does not end until the inspector lets go.
- On Windows a change of output size stops the old Spout sender before making the new one, because a second `pulsr` made while the first runs is listed as `pulsr_1` and receivers lose the picture; on a Mac the new one is made first.
- A Spout sender has only its name: `listSenders()` gives no uuid there.
- The desk draws whatever preview size comes, because Spout's preview is a halving of the picture that varies with the output size.
- The `window-all-closed` handler does nothing while `switching`, because off the Mac it quits the app and a switch of mode closes one mode's windows before the other's open.
- A page's own `window.close()` fires `closed` without `close`, so the desk's switch back to the single window hangs off `closed`.
- Windows has no app menu to quit from, so where output mode is offered off the Mac the menu gets a File menu (Exit).
- Name the sender for the system with `senderName(process.platform)` in the app and `senderKind(navigator.userAgent)` in the desk.
- The hidden output window is set to the output size after it is made (`createOutput`), because Windows makes no window larger than the screen's work area but lets one be set larger afterwards; left as made, every paint comes at the wrong size and is dropped.
- The projector is real full screen on Windows and never `resizable: false` as well, because the two together make it larger than the screen; a borderless window there leaves the taskbar showing and can be resized by its edges. On a Mac it stays a borderless window.
- The hidden output window is `frame: false, thickFrame: false`, because on Windows an offscreen window paints frame and resize border too, which add a few pixels that vary with display scaling; it was the only combination exact at 720p, 1080p and 4K.
- `createOutput` corrects its own size (`resize`, `onSkip`, within `FIT_REACH` and at most `FIT_TRIES` times), because even frameless Windows can hand back a window a pixel or two larger than asked.
- Electron's shared texture carries no lock and no fence on Windows (electron #52517); the frames the app is handed have never been seen torn, so torn reads in a fast-polling receiver are between Spout's sender and receiver, not in the app.
- The Mac app's icon is in layers (`desktop/pulsr.icon`), so packing it needs Xcode 26 or newer, which is why the release job runs on `macos-26`; Windows and Linux take `desktop/icon.png` and `desktop/icons/`.
- electron-builder's afterPack hook is `scripts/after-pack.cjs`, which runs the two below. `scripts/relink-frameworks.cjs` puts `Syphon.framework`'s symlinks back, because npm ships them as plain copies and codesign then refuses the app ("bundle format is ambiguous"); the `.node` finds the framework through `@loader_path`, so the two stay side by side, unpacked from the asar.
- `scripts/carry-runtime.cjs` copies the Visual C++ runtime (`msvcp140.dll`, `vcruntime140.dll`, `vcruntime140_1.dll`) beside the Spout binding, because a clean Windows machine lacks it and the `.node` then fails with "The specified module could not be found".
- `scripts/installer.nsh` sets the per-user Windows GPU preference (`HKCU\Software\Microsoft\DirectX\UserGpuPreferences`, `GpuPreference=2;`) unless one is set, because a Spout receiver cannot open a texture from another graphics adapter, and that preference reorders adapters for the whole process where Chromium's `force_high_performance_gpu` would not. Tested on a desktop PC with a discrete and an integrated GPU: the picture arrives only when sender and receiver share an adapter, and the sender shows no error in a mismatch.
- `adaptersOf` names each adapter once, drops the software adapter (vendor 0x1414) and takes the first as the one in use, because `app.getGPUInfo('basic')` marks none `active` on Windows and repeats the one that virtual displays draw through.
- Checking for updates (`desktop/updates.js`, never unasked) reads where `releases/latest` on github.com redirects to, through `net.request` with `redirect: 'manual'`, because GitHub's API allows only 60 unsigned requests an hour per address and `net.fetch` gives an empty `url` and throws on `redirect: 'manual'`.
- A new library in the page, or code adapted from someone else's, adds its licence to `THIRD_PARTY_LICENSES.txt`, because the build strips every licence comment; a library of the app's own process adds its to `desktop/notices/`. Both are copied to `Resources/notices` and opened from Help.
- Run a packed app with `--user-data-dir=<a scratch folder>`, so that it does not touch the installed app's mode file, settings or bank.
- Run `npx asar extract-file` from a scratch folder, never the project folder: it writes into the current folder, so extracting a packed app's `package.json` overwrites the project's (`.claude/settings.json` asks before any `asar extract`).
- `name` in `package.json` and `appId` in `electron-builder.yml` stay as they are, because the Windows installer upgrades an installed app in place only while both stay the same (`tests/identity.test.js` holds them).
- The preload is `desktop/preload.cjs` because a sandboxed preload cannot be an ES module.
- Names that arrive from outside (OSC addresses, MIDI targets, links, the desk's actions) are looked up with `Object.hasOwn`, never `in` or a bare index, so `constructor` and the like are not taken for entries.

## Wallpaper

- The wallpaper (`wallpaper.html`, `src/wallpaper/`) draws its look as a splitclock view (`createView`), so a preset set in a scene cannot go in `LOOKS` (`src/wallpaper/looks.js`); a wallpaper test holds to it.
- The wallpaper draws the site's own presets, but a copy already published stays as it was built: a changed look reaches it only with a new `npm run wallpaper` that is published again, and a new flat look only once its preset is named in `LOOKS` as well.
- `wallpaper.html` takes the host's settings and sound in a plain inline script, because a host may send them before the page's module has run.
- The page holds itself to the host's frame rate, because hosts are not bound to limit it.
- `src/wallpaper/picker.js` works by mouse moves and left clicks alone and draws its own list, because a wallpaper is given no keys and, on some hosts, no wheel and no right click.
- The wallpaper works its pixel ratio out from the screen's size (`densityFor`), never from `devicePixelRatio`, because hosts say 1 on every screen and everything on a fine one came out at half its size.
- The picker is sized by its font (`em`, `--scale`), never by a transform, because WebKit holds small lettering to a least size and the names outgrew a box that was scaled up afterwards.
- Whatever changes the picture other than sound calls `stir()` in `src/wallpaper/index.js`, because with "still on silence" on nothing is drawn once the ridge is flat, and the change would not show.
- The spectrum a wallpaper is given means different things by system (`tuningFor` in `src/wallpaper/sound.js`): decibels squeezed into 0 to 1 on a Mac, plain loudness that follows the computer's volume on Windows. Tune one without the other, because read the wrong way the ridge comes out over twice as far from pulsr's own as a flat line.
- A wallpaper look whose backdrop has a chart or ruler the ridge is laid over goes in `RULED` (`src/wallpaper/looks.js`), because the two part as soon as the camera stands further back.
- A page cannot change the host's settings, so a look picked on the page is kept with the setting it was picked over (`lookOn`), and whichever changed last holds.

## The phone page

- The page for an app on a phone (`vite.phone.config.js`) is the site's own, with its sound and its controls swapped for `src/phone/`, so whatever `main.js` newly asks of `capture` or of the controls needs a part in those two as well (a test holds to it for the sound).
- A look written as text (`writeLook`) always names its preset, though a link leaves the site's opening one unsaid, because a phone app may open on another and would take it for its own; `src/phone/pasted.js` reads a link that leaves it unsaid as the site's.
- A look shared from a phone is a link to `/look`, never to the front page, because Android can claim a link only by its path, and would otherwise take every link to the site into the app. `public/look.html` sends everyone else on to the site, and `public/.well-known/` names the apps whose links they are, so a deploy has to carry hidden files.
- What the page tells an app and what an app may ask of it are listed at the head of `src/phone/controls.js` and in its `window.phone`: a name there stays as it is, because the apps are built apart from the page and look for it.

## The Android app

- `android/` is the phone page with native screens round it (Kotlin, Compose). It needs JDK 17 or newer (`JAVA_HOME`) and the Android SDK (`ANDROID_HOME`); Gradle comes by its own wrapper. The build runs `vite.phone.config.js` itself and takes the looks' pictures and their list (`looks.mjs`) from the repo, so nothing of pulsr's is copied into that folder.
- The app asks for no INTERNET permission and answers every address but its own with a 404, because it hears what the phone plays and has to be able to say that none of it leaves. The page is served under a made-up https address, because a web view gives WebGPU only to a secure one.
- `tests/android.test.js` holds the names in `Show.kt` to those in `src/phone/controls.js`, because nothing else would notice one that had changed.
- The phone's own sound comes from `Visualizer` in snapshots scaled up block by block; `Joined`, `Levels` and `Energies` put the stream and its loudness back. They are plain Java with no Android in them, so that recorded snapshots can be played through them on a computer.
- `Mix` asks for a snapshot every 3 ms though one holds 21, because asked less often the stream breaks up, and for the loudness with each, because it changes once in a block and `Levels` goes by when.
- A screen is laid out by `LocalExtent` (`Parts.kt`), the size it has now, never by what the device is, because a window may be split, folded or turned at any time and large screens refuse to be turned by an app.
- The web view never takes the focus, because it would take every press of a television's remote with it; what can be pressed says `ringed` (`Remote.kt`), because nothing else shows across a room what the remote has chosen.
- A graphics driver may refuse a look and take the whole device down with it, which three only logs, so `Show` watches the page's console for it, opens the page again and puts on the last look that was seen drawn.
- Libraries are held to what compiles against SDK 36 (the Compose BOM above all), and the Compose plugin to the Kotlin that the Android plugin brings, because the two must be the same version.
- The version is `package.json`'s, and the number Android goes by is worked out from it (`app/build.gradle.kts`), because that has to grow with every release.
- The release workflow builds the app in one job and signs it in another that runs none of the project's code, because a signing key that got out could not be changed: a phone takes updates only from the same one.
- Logs: `adb logcat -s pulsr`. A debug build has `.debug` on its name, so it sits beside a released one.

## Tests and checking pictures

The tests (vitest, `tests/`) cover only plain arithmetic and data; nothing in them draws. A change to how something looks is checked by eye in the running page: the `verify` skill says how (cover, `window.pulsr.toLive`, links, both backends, both palettes, the console).

- When measuring frame rate, close the desktop app and any other page drawing pulsr first, because they share the GPU.
- Measure frame cost and look-change hitches on a frozen build (`npm run build`, then `npm run preview`) in a page in front, never on the dev server (unbundled modules, hot updates) or in a hidden or background tab, which the browser throttles.
- A hand-called three.js render loop must call `nodes.nodeFrame.update()` first, or every pass drawn before the scene (`updateBefore`, render targets) is skipped and the numbers are far too low.
- Timestamp queries misread on Apple GPUs (a frame's passes summed to several times the frame), so time frames back to back instead.
- `gl.finish()` returns at once in Chrome, so it times nothing: time WebGL work with `gl.fenceSync` and `gl.clientWaitSync`.
- After a hot update, `await import('/src/...')` in the console loads a second copy of that module, not the one the page runs: reach the running page through `window.pulsr`, or reload first.
- Changing look costs 20 to 120 ms in one frame, almost all of it three building nodes and shader code in JavaScript, and seeing a look again costs the same, because it is built afresh.

## Conventions

- Comments say what a thing is and why, in plain words, for readers of an open-source project. Names are plain English too (`along`, `seen`, `behind`), not jargon.
- Tunable numbers are named constants at the top of the file with a comment giving their unit.
- `README.md` is in the owner's own words, odd spellings included: change only a fact that has stopped being true (a count, a key, a system), and the folded control list, which has to match the app.
- `README.md` is also edited on GitHub's site: `git fetch` before taking local `main` to match origin.
