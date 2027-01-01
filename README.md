# pulsr

### its just a dumb free visualiser but it looks very cool imo. this is one of 109 (currently) unique presets:

<p align="center">
  <img src="docs/screenshots/hero.webp" alt="the spaghettify look, a black hole with the ridge as its disc" width="100%" />
</p>

**[try it in your browser](https://pulsrviz.app/)** or **[download the desktop app](https://github.com/1337raspberry/pulsrweb/releases/latest)**

i'm autistic as shit and i like when music syncs up with visuals. i made this for me because its fun and it looks cool on my second monitor. its free, its open source, use it however you want.

it listens to whatever you're playing and draws it as a big stack of wiggly lines (with specially tuned parameters that makes it react better than "normal" visualisers imo, [more on that later](#special-sauce)). then theres the stupid amount of stuff you can do to those lines, like turn them into a sea of liquid metal and float some rubber ducks on it. why? why not dude its fun and looks cool

nothing you play leaves your computer. there's no accounts, no server and no tracking. its just free, i enjoy making it, i enjoy looking at it, i hope you enjoy it too.

## the looks

there's 109 presets right now. some are just nice clean lines, some are full 3D scenes, and some of them barely have a line in them at all.

<p align="center">
  <a href="docs/screenshots/looks.webp"><img src="docs/screenshots/looks.webp" alt="every preset, named" width="100%" /></a>
</p>

press `E` for the picker and click on whatever looks good. if you like one hit keep and it goes in your bank, then the number keys bring it back.

<p align="center">
  <img src="docs/screenshots/picker.webp" alt="the main window with the picker and the options open" width="100%" />
</p>

the 3D scenes are heavy, and any look can take a few seconds to load the first time you open it. it's quick after that tho (we cant precompile the shaders because theres like trillions of combinations or whatever idk maths dude). if your computer is old or youre on integrated graphics or whatever then stick to the 2d ones.

### making your own

most looks are a shape, a line, a tint, a backdrop, a filter (or two) and some colours, and you can swap all of it out. the abstract ones mostly do their own thing but you can still mess with the colours and filters. press `P` and go ham. this is the options with everything unfolded. You can tweak a shitload:

<p align="center">
  <img src="docs/screenshots/options.webp" alt="every option in pulsr, laid out side by side" width="100%" />
</p>

or just press `R` until something good comes up, thats pretty much what i do. `A` does it for you on a timer so you can leave it on while you jam out to music or in the background of a party or whatever (i did this recently, people seemed very fond of the randomiser)

"copy look" in the options gives you a link to exactly what you've got on screen, so you can send it to somebody or paste it back in later.

## the main keys

| key | what it does |
| --- | --- |
| `E` | the picker |
| `P` | the options |
| `R` | random look. `shift + R` goes back if you skipped a good one or didnt save in time |
| `A` | auto mode, changes the look by itself every X seconds or beats |
| `1` to `0` | your saved looks. `shift` and a number saves one |
| `F` | full screen. `shift + F` hides everything except the picture |
| `M` | tap along if it's missing the beat (most looks only use this info for very supplementary stuff tho) |
| `H` | do the drop now (many presets have cool stuff that happens when a loud thing happens) |
| `W` | splitclock, a bunch of random looks at once round a clock, inspired by no particular tv show from the early 2000s |

there's a lot more than that, the full list is further down.

## if you're a VJ

<p align="center">
  <img src="docs/screenshots/desk.webp" alt="the control desk" width="100%" />
</p>

the desktop app can send its picture straight into resolume, OBS, madmapper or whatever else you use, over syphon on mac and spout on windows. `shift + O` turns on output mode, which swaps the window for the control desk up there. the picture goes out clean as `pulsr`, at whatever size you set. if you've not got any other software, the desk can also just put it full screen on a projector or second display.

- **midi** - pads on notes 36 to 51 are your first 16 saved looks. for anything else, pick it in the options, press learn and hit a pad or move a knob
- **osc** - listens on port 9000 unless you change it. say yes to the firewall when it asks
- `X` blacks out, `Z` freezes, `H` sets off a drop whenever you want one
- open every look you're gonna use once before the show, on the machine you're using. the first load of a look can freeze the picture for a few seconds, and you dont want that happening live i would guess (fuck if i know does this project look like the output of somebody who is often in clubs lmfao)

<details>
<summary>every single key, midi thing, osc address and setting. its long</summary>

**Keys**

| key | does |
| --- | --- |
| `1 to 9, 0` | the bank’s slots one to ten |
| `shift + 1 to 9, 0` | keeps the look in that slot |
| `left, right` | the bank’s previous and next slot (also [ and ]) |
| `E` | the looks: a picture of every preset, to pick from and keep in the bank, and of everything each part of a look can be |
| `up, down` | the previous and next choice in the part of a look last opened: the presets, until another is |
| `R` | a random look; with shift, back one |
| `cmd or ctrl + Z` | takes back the last change made by hand |
| `A` | auto on and off |
| `T` | the next palette |
| `G` | the next colours |
| `V` | the camera back to the front |
| `X` | blackout |
| `Z` | freeze |
| `W` | splitclock on and off: random looks share the screen round a clock |
| `M` | tap the tempo; with shift, back to the beat in the music |
| `H` | sets off a drop now, as if the bass had just come in |
| `U` | hides everything over the picture, and brings it back as it was |
| `F` | full screen |
| `shift + F` | clear screen; esc leaves |
| `P` | the options: the same panel as the looks, where it was last left |
| `Q` | pause on silence |
| `S` | start or stop listening |
| `I` | choose the sound input |
| `O` | open music files |
| `shift + O` | output mode with its control desk, and back: in the desktop app on a Mac or Windows (also cmd or ctrl + shift + O) |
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

Learn ties a pad, a key or a button to any of: random look, back one look, next palette, next colours, next preset, previous preset, next slot, previous slot, reset view, blackout, freeze, auto on/off, clear screen, splitclock on/off, milky mode on/off, tap tempo, beat from the music, drop; to a slot; or to any setting. It ties a knob or a fader to any slider or list.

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
| `/pulsr/clear [0 or 1]` | the same, for clear screen |
| `/pulsr/splitclock [0 or 1]` | the same, for splitclock |
| `/pulsr/milky [0 or 1]` | the same, for milky mode |
| `/pulsr/tap` | a tap of the tempo: from the second, beats keep the taps’ pace |
| `/pulsr/tap/off` | back to the beat in the music |
| `/pulsr/drop` | sets off a drop now, as if the bass had just come in |
| `/pulsr/set/<setting> <value>` | a setting to a value of its own, as listed below |
| `/pulsr/knob/<setting> <0 to 1>` | a setting to a point along its range or its list |
| `/pulsr/look <text>` | a whole look, as “copy look” writes it |

A button that sends 1 going down and 0 coming up works as it is: the 0 is ignored where an address only does something.

Numbers can be whole or decimal. Names are sent as text.

**Settings**, for `/pulsr/set` and `/pulsr/knob`

| setting | in the options | takes |
| --- | --- | --- |
| `preset` | visual preset | duke, floatylamp, idkfa, indigo, division, borealis, diorama, elevate, funnies, greenlcd, heatgraph, lido, og, openlate, p100, sillyscope, sumi, tspin, vlookup, walldots, bart, blip, bside, camino, cathode, flashy, floob, harmonics, helltube, lighthole, llama, mirrorhole, moshtext, obi, runner, spacecam, struggler, ttyworld, bathtime, blissful, dunes, highway, lacquer, moon, plaza, snare, vapor, bios, clearwater, fionnsway, glowtide, haar, hellscape, hokusai, lagoon, launchbay, marshmallow, md, motocross, nightswim, northpole, vespers, afterimage, allotment, bulkhead, bump, chopped, coaster, collisions, conch, contour, demodisc, dubplate, exosigil, fleetings, flyposted, hazard, hexes, homepage, hypersurge, jumper, kerning, liquid, livery, loopy, manual, masking, molars, nostep, panelgap, polygraph, porpoisus, quorum, reserve, reticle, search, sigil, skinned, slaps, smallhours, spaghettify, spines, sprue, stowage, tendrils, trackwork, twofaced, uplift, waterslide |
| `palette` | palette | ayu, catppuccin, dracula, everforest, gotham, greyscale, gruvbox, kanagawa, nord, one-dark, print, rose-pine, solarized, tokyo-night |
| `colours` | colours | a name from the colours list of the palette that is on |
| `scene` | 3d scene | none, campsite, coldstart, dunes, fionnsway, haar, hellscape, highway, hills, lacquer, lagoon, launchbay, minidisc, moon, motocross, natatorium, nave, northpole, plaza, sea, snare, vapor |
| `shape` | shape | accretion, afterimage, allotment, barrel, beam, bounce, bulkhead, bump, bundle, canyon, chopped, coaster, collisions, conch, contour, demodisc, drum, dubplate, duke, exosigil, flat, fleetings, flyposted, hallway, hazard, hexes, homepage, hypersurge, idkfa, indigo, joyride, jumper, kerning, lavalamp, liquid, livery, loopy, manual, masking, mobius, molars, nostep, panelgap, porpoisus, puddle, quorum, radar, reserve, reticle, rollup, sandwich, search, sigil, skinned, slaps, smallhours, smallworld, spines, sprue, stowage, tendrils, traces, trackwork, twirl, twofaced, uplift, vinyl, waterslide, wormhole |
| `line` | line | area, bricks, chrome, dots, drip, flames, glass, grid, neon, nib, papercut, ribbon, scope, sketch, skyline, solid, sparks, string, veils, wireframe, yarn, zap, celsea, clearwater, dirt, dust, glowtide, heath, lacquer, lava, mercury, monolith, obsidian, petrol, polycarb, poolwater, sand, skin, snow, surf, tiles, turf, woodcut |
| `tint` | tint | none, borealis, chameleon, embers, flashbulb, frets, glitter, haze, oilslick, onetwo, p7, prism, recede, redshift, relief, series, sonar, swell, teletext, thermal, wake |
| `backdrop` | backdrop | aurora, channels, cinders, cityglow, clearnight, cutout, daydream, dusk, earthrise, eclipse, faceplate, flyer, fujiyama, gasgiant, glyphfall, graticule, maze, moons, nebula, pipes, plain, retrosun, smokies, spreadsheet, stargazer, studio, summer |
| `filter` | filter | none, bleed, bonfire, deepend, echo, foil, fringe, glowup, haze, spot, tiltshift, tubes, vignette, arcade, blueprint, bodycam, cctv, cel, flurry, fpv, holo, ledwall, mirage, onebit, pixelart, plotarea, pocket, pressrun, ps1, stacker, storm, super8, telly, thermal, tracking, vector, vfd, vhs, washi, windowpane, braille, teletext, tty, typewriter, doily, eddies, fluted, inkblot, kaleido, magnets, mirror, mosh, parquet, stairwell, vortex |
| `filter2` | second filter | none, bleed, bonfire, deepend, echo, foil, fringe, glowup, haze, spot, tiltshift, tubes, vignette, arcade, blueprint, bodycam, cctv, cel, flurry, fpv, holo, ledwall, mirage, onebit, pixelart, plotarea, pocket, pressrun, ps1, stacker, storm, super8, telly, thermal, tracking, vector, vfd, vhs, washi, windowpane, braille, teletext, tty, typewriter, doily, eddies, fluted, inkblot, kaleido, magnets, mirror, mosh, parquet, stairwell, vortex |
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
| `notes` | notes | 0 to 24 |
| `sparks` | sparks | 0 to 6 |
| `orbs` | orbs | 0 to 8 |
| `boat` | boat | 0 to 1 |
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
| `spacing` | spacing | 0.05 to 2 |
| `depthScale` | depthScale | 0.2 to 1.5 |
| `fadeCurve` | fadeCurve | 0 to 3 |
| `alpha` | alpha | 0.1 to 1 |
| `fov` | fov | 15 to 75 |
| `tilt` | tilt | 2 to 75 |
| `drift` | drift | 0 or 1 |
| `lensFocus` | focus height | 0 to 1 |
| `lensDepth` | focus depth | 0 to 0.5 |
| `lensAngle` | angle | -60 to 60 |
| `lensBlur` | blur | 0 to 2 |
| `lensRamp` | falloff | 0.05 to 1 |
| `lensSway` | sway | 0 to 1 |

</details>

<details>
<summary>no picture in your other software on a windows laptop?</summary>
<br>

if `pulsr` shows up in the list but there's no picture, your laptop probably has two graphics cards and they're on one each. spout can't pass a picture between them.

the installer already asks windows to run pulsr on the good one. if that's not enough, the desk's output section tells you which one it's on, and "draw on" swaps it over (pulsr restarts when you do). you can do the same for your other software in windows settings > system > display > graphics.

</details>

## get it

the website is the quick way to try it. in chrome or edge on a computer it can listen to a tab or your whole screen, and any browser can play your own music files or use a mic.

the desktop app is the proper version. it hears everything your computer is playing without any of the screen sharing fuckery, and it's the one with syphon, spout, osc and the desk mode.

| | download | notes |
| --- | --- | --- |
| **mac** | `.dmg` | apple silicon only. needs macOS 14.2 or newer to hear your computer's sound |
| **windows** | `.exe` | 64 bit |
| **linux** | `.deb` or `.rpm` | intel/amd and arm. the command is `pulsrgui`. no syphon or spout on here sorry |

they're all in [releases](https://github.com/1337raspberry/pulsrweb/releases/latest).

> ⚠️ none of these are signed, so your computer will whine about it the first time. on mac go to system settings > privacy & security and hit "open anyway". on windows it's "more info" and then "run anyway". I might get around to notarizing for macos at some point since i was a fool and paid apple for a developer account but is it worth it? probably not.

it never checks for updates by itself. there's a button for it in help > about pulsr (press alt to see the menu on windows).

<a id="special-sauce"></a>

## the special sauce of the audio bit - we're not using FFT

this is an IIR filter bank. same purpose as an FFT but different math.

FFT bins are linearly spaced but thats not how we hear music, we hear it logarithmically, each octave up is double the hz. a "standard" FFT tends to squash your bass into a very small section of the visuals and over represent the top octaves, where we dont actually have a lot of interesting stuff in music. like we dont need 40 bands wide to see sibilance yknow?

an FFT also has a single window length, so if you capture something repeating at 50hz the same way as something repeating at 1000hz you get less temporal resolution, and for this that matters a lot. on certain songs you can see individual notes in a bass guitar, and you can literally see the peak wobbling up and down as the string is vibrating, which is just extremely cool to see.

it's tuned mostly by eye and ear. it's not accurate and it's not meant to be, it's all being considered as a whole to look cool and to feel responsive and reactive. i always loved visualisers but im bummed out by ones that barely feel like they match the music. this one matches as much as i can make it. its the whole point

## run it yourself

you'll need [node](https://nodejs.org/).

```sh
git clone https://github.com/1337raspberry/pulsrweb
cd pulsrweb
npm install
npm run dev
```

then open http://localhost:8137

```sh
npm run desktop        # the desktop app
npm run desktop:pack   # build an installer for whatever you're on
npm test               # the tests
```

it's [three.js](https://threejs.org/) on webgpu, with webgl 2 as the fallback if your browser hasn't got it. the desktop app is electron.

## the robot

i built this with claude, same as [ramus](https://github.com/1337raspberry/ramus#notes-on-ai-assisted-development). it writes almost all of the code, i bring all the ideas, references, sketches and mockups, tune everything by eye and ear, and have guided this entire thing since day one. That's why so much of it is fucking stupid and autistic as shit and full of extremely niche references that literally only make sense to me. Oh theres an SGI logo in there? Cool unless you're a very specific type of 90s graphics nerd then you're not going to notice that. or the forth bridge or know what "haar" means or any of that. Anyway there was no genAI used here for assets other than code. I can write code, claude can write it 100x faster and better than me. I would consider it officially "dumb as fuck" to try and do this for no reward entirely by hand. That's why its free and MIT source. It was built on other peoples code that the robot ate up and it is very much in the spirit of remixes so please, remix it yourself if you want. vibe up some more looks and submit a PR dude its all good

## thanks

- [codevember 2026](https://github.com/acher249/codevember-2026) by Adam Chernick (MIT), which the liquid metal in `mercury` and `petrol` comes from
- [wobble-fx](https://github.com/dxu/wobble-fx/tree/main/stylized-water) by dxu (MIT), for the drawn water and skies in `lagoon` and friends
- [SMK, the National Gallery of Denmark](https://open.smk.dk/), for putting a scan of David's head in the public domain so i could stick it on a plinth

everything else it uses is in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

## see also

[pulsr](https://github.com/1337raspberry/pulsr) is the original, it does this in your terminal. [ramus](https://github.com/1337raspberry/ramus) is my plex music player, where the whole thing started.

there's a [trimmed down lightweight wallpaper engine version](https://steamcommunity.com/sharedfiles/filedetails/?id=3864006651) too.

## licence

[MIT](LICENSE). do whatever you want with it. just enjoy it please and if you use it somewhere lmk I'd love to see it in action
