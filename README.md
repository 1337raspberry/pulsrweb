## try it on the web here - https://pulsrviz.app/ or download a standalone version in [releases](https://github.com/1337raspberry/pulsrweb/releases)

### its just a silly lil visualiser but it looks very cool imo. 
### i'm autistic as shit and i like when music syncs up with visuals. do whatever you want with this

#### below is the readme proper featuring a bunch of slop prose from the robot. I'll rewrite it all properly at some point so it doesn't sound so dreadful

# README:

pulsr turns the sound playing on your computer into a ridge of lines that moves with the music, drawn in 3D in the browser. Play something in another tab, share that tab with the page, and watch it. Sharing a tab's sound needs Chrome or Edge on a computer. Every browser can play your own music files (pick them, or drop files or a folder on the page; they never leave your computer) or listen through a sound input, which in Firefox on Linux can be the "Monitor of …" input that carries everything the computer plays.

Nothing leaves your computer: the sound is analysed in the page, and there is no server, account or analytics.

## Keeping looks

Press P for the options. Everything here is in two of their folders (bank, random + auto) and on keys.

**The bank.** Looks you want to keep go in numbered slots, remembered by the browser (or the app) on that device. Shift with a number key keeps the current look in that slot, and the number key alone puts it back on; `0` is slot ten, and the left and right arrows (or `[` and `]`) go back and forward through the slots. Up and down step through the presets, or through whichever list in the options you last picked: a press on a list's name picks it without opening it, and the name lights up. In the list of presets those that are the ridge on its own come first, under `2D`, and those that put it in a scene after them, under `3D`. The lines are set out the same way: those for the ridge on its own under `2D`, and those the scenes take under `3D`. The filters are set out by kind: `modifiers`, which change the picture's light and colour, `overlays`, which show it as some screen, camera or print would or put weather, water or glass over it, `text`, which write it out in characters, and `distort`, which bend or fold it. With your own files playing, shift with left or right moves through the file. The options name, replace and empty slots, and export the whole bank as a file that another pulsr can import.

**Random and auto.** R puts on a random look. Most often it is put together from any of the shapes, lines, tints, backdrops, filters and colours; now and then it is one of the 2D presets just as it is, and more rarely one of the 3D ones, either with at most one filter added. With "even more random" it is always put together, and moves every slider but the music reactivity and the camera as well. "no 3D worlds" keeps random looks out of the scenes and the lines made for them (`mercury`, `turf`, `lava` and the rest), which are the heaviest to draw. The options can tell it to keep the colours, shape, line, tint, backdrop, filters, scene or objects as they are. A turns auto on and off: the look then changes by itself every so many seconds or beats, either to a random one or to the bank's next slot.

**Scenes.** A scene is a place for the ridge to stand in, in place of a backdrop behind it. The first is `sea`: calm liquid metal out to the horizon, with the ridge rising out of it and the sea mirroring what is above. In a scene the backdrop is its sky: a dome all round that stays where it is as the view turns, meets the sea in a little haze, and shows in the sea, the metal and anything chrome. `none`, the default, is the ridge on its own, with its backdrop behind it, as pulsr has always drawn it. The `bathtime` preset puts the sea on. The second is `hills`: green downs under an open sky, as a model landscape has them. The ridge there is a lawn of flock (short matte fibres, the `turf` line) that the music raises into hills, with the land rolling away round it to the horizon, cloud shadows drifting over it and gusts of wind brushing it with the treble. Its ground is solid, so what is dropped there bounces and rolls down into the hollows, and the lawn draws it gently back in among the hills so that it never lies still for long. The `bliss` preset puts the hills on. The third is `dunes`: a desert of the same kind, its sand (the `sand` line) raised into dunes by the music and running away in long crested waves to the horizon, under a sky with two moons (`moons`). The `dunes` preset puts the dunes on. The fourth is `vapor`: a polished floor of black and white tiles, level out to the horizon, as the first ray-traced pictures had under their chrome balls. The ridge there is the same floor (the `tiles` line), heaved up into hills by the music, and the floor mirrors the sky and everything that stands on it. Its ground is solid too. The `vapor` preset puts it on, on a worn tape (`vhs`). The fifth is `moon`: grey dust under a black sky, with no air, so that nothing pales with distance and the one low light is hard. The ridge there is a plain of dust (the `dust` line) that the music raises into peaks, each throwing a long black shadow across the plain, and round it the ground runs away to the horizon, pitted with craters and rising into rounded mountains, with the Earth in the sky (`earthrise`). Things weigh about a third of what they do elsewhere, so what is dropped falls slowly and bounces high. The `moon` preset puts it on, in greys, on an arcade monitor (`arcade`). The sixth is `snare`: a snare drum on a stand, seen from over it, and the ridge is its skin. The ridge is laid over the whole of the round head (the `skin` line, a white coated head), its rows bent to the hoop: the live row lies along the hoop at the front, standing at its full height the moment it is heard, the rows after it are shallower arcs, straight across the middle, and the oldest lies along the hoop at the back, by when it has sunk level. Round it are chrome hoops, lugs and tension rods and a shell lacquered in the palette's colour, lit by lamps over a dark stage whatever the sky. The drum is as big as the ridge is deep. Its skin is solid and springy: what is dropped on it bounces, sends a ring through it, and rolls off the edge if it gets there. The `snare` preset puts it on. The seventh is `motocross`: a dirt track through green hills, fenced in on both sides. The ridge there is the track's packed dirt (the `dirt` line), which the music raises into jumps, and the track runs on from it between its fences, over jumps of its own, and winds away into the hills. Along the fences are boards in the palette's colours, straw bales, pennants on poles and a chequered arch over the track. Its ground is solid, as the hills' is. The `motocross` preset puts it on, with its riders. The eighth is `northpole`: the North Pole at Christmas. The ridge there is a field of snow (the `snow` line), pale under any sky and glinting here and there, which the music raises into drifts, and round it the snow runs away in banks to pointed mountains. Behind the ridge stands the pole itself, striped red and white under a gilt ball, with its name on a board, and beside it a log cabin with lit windows and a string of lamps along its eaves. Its ground is solid, as the hills' is. The `northpole` preset puts it on, under the northern lights (`aurora`) with snow falling (`flurry`). The ninth is `hellscape`: a river of lava between black cliffs. The ridge there is the river (the `lava` line): a crust of dark rock broken into plates that drift with the flow, glowing through every crack and pouring out bright where the crust has gone, hotter where the music raises it and brighter with the bass. Beyond the cliffs the rock is split by glowing fissures and rises into crags, and at the far end of the river a volcano erupts, streams of lava running down its flanks, rocks thrown glowing from its crater on the beat and a plume of smoke lit from under. Its ground is solid, as the hills' is. The `hellscape` preset puts it on, under a sky of drifting embers (`cinders`). R puts a scene on now and then, and can be told to keep the scene that is on, or to keep to none. Seven filters need the ridge's lines on a plain ground, which a scene does not have: `haze`, `plotarea`, `pressrun`, `teletext`, `tubes`, `vector` and `xerox` are not offered while a scene is on.

**Objects.** Ducks, chrome balls and checked cubes drop into a scene and float, bounce and roll on the ridge and the sea; the options set how many of each, offering only those the scene on takes. Others have no weight and are scenery: chrome rings (`torus`) and a cube of bent tube (`tubecube`) turn slowly in the sky, and `cones`, marble `columns`, `palms` and `islands` stand out of the sea beside the ridge and off towards the horizon, as `trees` do on the hills. Among the dunes great `worms` swim through the sand far off, arcing out of it and diving back in. On the floor of `vapor` chrome `teapots` drop with the balls and cubes, cubes of glass (`prisms`) hang over it, bending what is seen through them and splitting its light into colours at their edges, and `busts` of Michelangelo's David in polished granite stand on plinths to either side, with the `columns`, rings and cones that the sea has. On the moon `landers` stand on the plain, each throwing a shadow of its own shape, and `ships` pass overhead: rockets whose flames beat with the bass, and saucers with lights running round their rims. On the snare's skin `plectrums` drop with the balls, cubes and teapots, thin rounded triangles of celluloid in the palette's colours, pearl and tortoiseshell, and so does a `drumkey`, the plated key a drum is tuned with: they tumble as they fall and lie flat where they land, sliding about as the skin heaves under them. On the motocross track `riders` come up it on dirt bikes, small and low in polygons, each in colours of its own: a rider keeps about a lane, drifting and weaving to either side of it, and faces up the track into the bumps coming at it. Its bike is carried up by the ground under its wheels, pitching and tilting with the slopes, and lifts its front wheel on the beat. Off the top of a rise it is thrown clear of the ground with its nose up, flies straight on, tips nose down as it falls and comes down again on its springs, its rear wheel throwing up dirt. They touch nothing but the ground. At the North Pole `baubles` drop with the balls and cubes, balls of coloured glass with a frosted band and a gilt cap, and so do `presents`, boxes in wrapping paper tied with ribbon, which tumble as they fall and come to rest the right way up. `candycanes` stand stuck in the snow beside the ridge, `firs` stand further off, their boughs laden with snow and hung with lamps that brighten with the music, each colour to its own part of it, and there are `snowmen` in top hats and scarves. Every so often a `sleigh` crosses the sky behind its reindeer, the leader's nose glowing red, leaving a trail of sparks. In the hellscape `skulls` drop with the balls and cubes, bone with embers glowing in their sockets that brighten with the bass, `spires` of black rock split by glowing veins stand along the cliffs, and the `ribs` of something huge stand arching out of the lava and the land. All of these only come with a scene. `sparks` rise off the ridge's peaks where the sound is loud; they are for the ridge on its own, and no scene takes them. A scene takes only some of the shapes, lines and backdrops: the sea takes the flat shape, the `mercury` and `petrol` lines and, as its sky, the `plain`, `dusk`, `daydream`, `retrosun`, `smokies`, `gasgiant`, `eclipse`, `aurora`, `stargazer`, `nebula`, `glyphfall` and `cinders` backdrops. The hills take the flat shape, the `turf` line and the same skies, with `summer` (clear blue, a few white clouds) before them and `moons` after; the dunes take the flat shape, the `sand` line and all of those skies, `moons` first; `vapor` takes the flat shape, the `tiles` line and all of those skies, `retrosun` first; the moon takes the flat shape, the `dust` line and all of those skies, with `earthrise` (black and starry, the Earth hanging in it) before them; the snare takes the flat shape, the `skin` line and the skies the hills take, `plain` first; the motocross track takes the flat shape, the `dirt` line and the skies the hills take, in their order; the North Pole takes the flat shape, the `snow` line and the skies the hills take, the night skies first (`aurora`, `stargazer`, `nebula`, `moons`); the hellscape takes the flat shape, the `lava` line and the skies the hills take, the dark and fiery ones first (`cinders`, `eclipse`, `dusk`, `retrosun`). Putting a scene on moves anything it does not take to the first it does, and leaving it moves nothing back.

**Tap tempo.** Whatever moves on the beat follows the kick drums pulsr hears, which suits music that has them. For music that does not, or a beat it keeps missing, tap M in time. Each tap is a beat, and from the second tap the beats carry on by themselves at the pace of your taps, measured over up to the last eight, in place of the ones heard. A single tap later on moves the beats onto that tap at the same pace, and a new run of taps sets a new one. Taps more than two seconds apart count as separate runs, so the slowest tempo is 30 beats a minute and the fastest 240. Shift+M hands the beat back to the music. Auto counts tapped beats too when it is counting in beats. A controller's pad or an OSC message can tap as well.

**Putting a slider back.** Right click a slider's name to put it back as the look had it: as the preset, the slot, the random look or the link that brought the look up left it.

## Playing it live

This part is about the desktop app, which is the one to play a show from. Its controls are in the options' control folder.

**Sound in.** Besides everything the computer plays, the app can listen to a microphone or to the line in from a mixer or sound card: "listen to mic / line in" when it starts, and I picks which input.

**Performance mode.** Shift+F fills the screen and keeps everything else off the picture: no status line, no options, no notices, no pointer, and the screen stays awake. Keys, controllers and messages still work, and any of them can turn the mode on and off. Esc leaves. X fades to black and back, and Z freezes the picture.

**MIDI.** "connect midi" listens to a controller. Pads on notes 36 to 51 and program changes put on the bank's slots. Anything else is tied by hand: pick what to tie, press learn, and move the control. A knob or fader moves a slider through its range or a list through its choices; a pad or button presses.

**OSC.** "osc in" listens for OSC messages on a port of your choosing (9000 unless changed).

- **Where to send.** To the address this computer has on the network, and that port. "control list" shows both once OSC is on. The sender has to be on the same network.
- **The firewall.** The first time OSC is switched on, the computer's firewall may ask whether pulsr may accept incoming connections. Allow it: until then, only senders on the same computer get through. A firewall that does not ask may need pulsr, or the UDP port, allowed in its settings.
- **What to send.** A button that sends 1 going down and 0 coming up works as it is. Numbers can be whole or decimal, and names are sent as text.

**The control list.** "control list" opens every key, what a controller does, every OSC address and every setting a message can name, in a sheet beside the options. "print" on the sheet puts it on paper, and each release comes with the list for that version as a PDF. The same list is here:

<details>
<summary>The control list</summary>

**Keys**

| key | does |
| --- | --- |
| `1 to 9, 0` | the bank’s slots one to ten |
| `shift + 1 to 9, 0` | keeps the look in that slot |
| `left, right` | the bank’s previous and next slot (also [ and ]) |
| `up, down` | the previous and next choice in the list last picked in the options: the presets, until another is picked |
| `R` | a random look; with shift, back one |
| `A` | auto on and off |
| `T` | the next palette |
| `G` | the next colours |
| `V` | the camera back to the front |
| `X` | blackout |
| `Z` | freeze |
| `M` | tap the tempo; with shift, back to the beat in the music |
| `F` | full screen |
| `shift + F` | performance mode; esc leaves |
| `P` | the options |
| `Q` | pause on silence |
| `S` | start or stop listening |
| `I` | choose the sound input |
| `O` | open music files |
| `B, N` | the previous and next file |
| `shift + left, right` | back and forward ten seconds in a file |
| `D` | diagnostics |

**MIDI**, before anything is tied

| from the controller | does |
| --- | --- |
| notes 36 to 51 | the bank’s slots 1 to 16, on any channel |
| program change 0 to 15 | the bank’s slots 1 to 16 |
| any other pad, key or button | whatever it is tied to with learn: an action, a slot, or a switch or list to step through |
| any knob or fader | the slider or list it is tied to with learn, moved through its whole range |

Learn ties a pad, a key or a button to any of: random look, back one look, next palette, next colours, next preset, previous preset, next slot, previous slot, reset view, blackout, freeze, auto on/off, performance mode, tap tempo, beat from the music; to a slot; or to any setting. It ties a knob or a fader to any slider or list.

**OSC**

| address | does |
| --- | --- |
| `/pulsr/roll` | a random look |
| `/pulsr/back` | back one look |
| `/pulsr/slot <n>` | the bank’s slot n |
| `/pulsr/slot/<n>` | the same, for a button that cannot send a number of its own |
| `/pulsr/slot/next` | the bank’s next slot |
| `/pulsr/slot/previous` | the bank’s previous slot |
| `/pulsr/save <n>` | keeps the look in slot n |
| `/pulsr/preset <name>` | a preset by name |
| `/pulsr/preset/next` | the next preset |
| `/pulsr/preset/previous` | the previous preset |
| `/pulsr/palette [<name>]` | a palette by name, or the next one |
| `/pulsr/colours [<name>]` | the palette’s colours by name, or the next |
| `/pulsr/view/reset` | the camera back to the front |
| `/pulsr/blackout [0 or 1]` | off or on; with nothing, the other of the two |
| `/pulsr/freeze [0 or 1]` | the same, for freeze |
| `/pulsr/auto [0 or 1]` | the same, for auto |
| `/pulsr/performance [0 or 1]` | the same, for performance mode |
| `/pulsr/tap` | a tap of the tempo: from the second, beats keep the taps’ pace |
| `/pulsr/tap/off` | back to the beat in the music |
| `/pulsr/set/<setting> <value>` | a setting to a value of its own, as listed below |
| `/pulsr/knob/<setting> <0 to 1>` | a setting to a point along its range or its list |
| `/pulsr/look <text>` | a whole look, as “copy look” writes it |

A button that sends 1 going down and 0 coming up works as it is: the 0 is ignored where an address only does something.

Numbers can be whole or decimal. Names are sent as text.

**Settings**, for `/pulsr/set` and `/pulsr/knob`

| setting | in the options | takes |
| --- | --- | --- |
| `preset` | visual preset | division, 3ddvd, 4am, bart, blip, bold, borealis, bside, camino, cathode, closeup, diorama, dmg, elevate, fizzy, flashy, floob, funnies, harmonics, heatgraph, helltube, immersive, lido, lighthole, lightspeed, llama, magma, mirrorhole, moshtext, nosta, obi, og, openlate, p100, polygraph, pulse, redpill, runner, saver, snowday, spacecam, spacedots, struggler, sub, sumi, tower, tspin, ttyl, ttyworld, vlookup, walldots, woims, bathtime, bliss, dunes, hellscape, moon, motocross, northpole, snare, vapor |
| `palette` | palette | ayu, catppuccin, dracula, everforest, gotham, greyscale, gruvbox, kanagawa, nord, one-dark, rose-pine, solarized, tokyo-night |
| `colours` | colours | a name from the colours list of the palette that is on |
| `scene` | 3d scene | none, dunes, hellscape, hills, moon, motocross, northpole, sea, snare, vapor |
| `shape` | shape | barrel, bounce, bundle, canyon, drum, flat, galaxy, hallway, joyride, marble, meander, mobius, plumbing, puddle, radar, rollup, sandwich, smallworld, totem, twirl, vinyl, wormhole |
| `line` | line | area, bricks, chrome, clay, dashed, dots, drip, fairy, flames, glass, grid, neon, nib, papercut, ribbon, scope, sketch, skyline, solid, sparks, traces, veils, wireframe, yarn, zap, dirt, dust, lava, mercury, petrol, sand, skin, snow, tiles, turf |
| `tint` | tint | none, borealis, chameleon, crest, embers, flashbulb, glitter, haze, oilslick, onetwo, p7, prism, recede, redline, redshift, relief, series, sonar, swell, teletext, thermal, tidelines, wake |
| `backdrop` | backdrop | aurora, channels, cinders, cityglow, daydream, dusk, earthrise, eclipse, gasgiant, glyphfall, graticule, maze, moons, nebula, pipes, plain, retrosun, ricochet, smokies, spreadsheet, stargazer, studio, summer |
| `filter` | filter | none, bleed, bonfire, deepend, echo, foil, fringe, glowup, haze, solarise, spot, tiltshift, tubes, vignette, arcade, blueprint, bodycam, cctv, cel, flurry, fpv, holo, ledwall, mirage, nightsight, onebit, pixelart, plotarea, pocket, pressrun, ps1, scope, stacker, storm, super8, telly, thermal, tracking, vector, vfd, vhs, windowpane, xerox, braille, teletext, tty, typewriter, fluted, kaleido, mirror, mosh, vortex |
| `filter2` | second filter | none, bleed, bonfire, deepend, echo, foil, fringe, glowup, haze, solarise, spot, tiltshift, tubes, vignette, arcade, blueprint, bodycam, cctv, cel, flurry, fpv, holo, ledwall, mirage, nightsight, onebit, pixelart, plotarea, pocket, pressrun, ps1, scope, stacker, storm, super8, telly, thermal, tracking, vector, vfd, vhs, windowpane, xerox, braille, teletext, tty, typewriter, fluted, kaleido, mirror, mosh, vortex |
| `ducks` | ducks | 0 to 8 |
| `balls` | balls | 0 to 6 |
| `cubes` | cubes | 0 to 6 |
| `torus` | torus | 0 to 3 |
| `tubecube` | tubecube | 0 to 2 |
| `cones` | cones | 0 to 4 |
| `columns` | columns | 0 to 6 |
| `palms` | palms | 0 to 6 |
| `islands` | islands | 0 to 5 |
| `trees` | trees | 0 to 9 |
| `worms` | worms | 0 to 3 |
| `teapots` | teapots | 0 to 3 |
| `prisms` | prisms | 0 to 4 |
| `busts` | busts | 0 to 6 |
| `ships` | ships | 0 to 4 |
| `landers` | landers | 0 to 3 |
| `plectrums` | plectrums | 0 to 6 |
| `drumkey` | drumkey | 0 to 2 |
| `riders` | riders | 0 to 5 |
| `baubles` | baubles | 0 to 8 |
| `presents` | presents | 0 to 6 |
| `candycanes` | candycanes | 0 to 12 |
| `firs` | firs | 0 to 10 |
| `snowmen` | snowmen | 0 to 3 |
| `sleigh` | sleigh | 0 to 1 |
| `skulls` | skulls | 0 to 8 |
| `spires` | spires | 0 to 10 |
| `ribs` | ribs | 0 to 2 |
| `sparks` | sparks | 0 to 6 |
| `peak` | height | 0.05 to 1.5 |
| `speed` | speed | 2 to 80 |
| `rows` | depth | 10 to 240 |
| `gamma` | gamma | 1 to 8 |
| `floorCut` | floorCut | 0 to 0.9 |
| `gain` | gain | 0.5 to 3 |
| `attack` | attack | 0.05 to 1 |
| `decay` | decay | 0.05 to 1 |
| `rising` | rising | 0 or 1 |
| `flow` | flow | away, towards live |
| `pause` | pause on silence | 0 or 1 |
| `sync` | file sound sync | -300 to 300 |
| `lineWidth` | line width | 0.5 to 6 |
| `spread` | spread | 0 to 4 |
| `smooth` | smooth | 0 to 0.6 |
| `grain` | grain | 0 to 0.3 |
| `noise` | noise | 0 to 0.1 |
| `span` | span | 0.2 to 2 |
| `edgeTaper` | edgeTaper | 0 to 0.5 |
| `axisCurve` | axisCurve | 0.4 to 1.2 |
| `trench` | trench | 0 to 0.6 |
| `spacing` | spacing | 0.05 to 0.6 |
| `depthScale` | depthScale | 0.2 to 1.5 |
| `fadeCurve` | fadeCurve | 0 to 3 |
| `alpha` | alpha | 0.1 to 1 |
| `fov` | fov | 15 to 75 |
| `tilt` | tilt | 2 to 75 |
| `drift` | drift | 0 or 1 |

</details>

## Run it locally

```
npm install
npm run dev
```

Then open http://localhost:8137/

## Desktop app

The same page also runs as a desktop app for macOS, Windows and Linux, built with Electron. There it can listen to everything the computer plays without anything being shared: start it, click "listen to this computer", and play music in any app. On a Mac this needs macOS 14.2 or later, and macOS asks once whether pulsr may hear the computer's sound.

```
npm run desktop        # build the page and open it in the app
npm run desktop:dev    # open the app on the dev server (run `npm run dev` first)
npm run desktop:pack   # build an installer for this system into release/
```

The Mac app is signed ad hoc, so macOS refuses it the first time it is opened: allow it under System Settings, Privacy & Security, "Open Anyway". Windows shows a similar warning, with "More info" and then "Run anyway". On Linux the app comes as a `.deb` for Debian, Ubuntu and their relatives and an `.rpm` for Fedora, openSUSE and theirs (building the `.rpm` needs `rpmbuild`). Its command there is `pulsrgui`, since plain `pulsr` is the terminal program.

Pushing a version tag (`v` and the version in `package.json`) has GitHub build the installers for all three systems and attach them to a draft release.

## Tests

```
npm test
```

## See also

[pulsr](https://github.com/1337raspberry/pulsr), the original terminal program.

## Thanks

The liquid metal of the `mercury` and `petrol` lines and the filaments of the `plasma` backdrop follow two days of Adam Chernick's [Codevember 2026](https://github.com/acher249/codevember-2026) (MIT): Melt and Bolt.

The head of David on the `busts` is cut down from the scan of a plaster cast of it (KAS2232) that [SMK, the National Gallery of Denmark](https://open.smk.dk/), has placed in the public domain.

## Licence

MIT
