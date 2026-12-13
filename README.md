# TI-99/4A Motherboard Explorer

[![Tests](https://github.com/spiderhan/ti99-motherboard-explorer/actions/workflows/tests.yml/badge.svg)](https://github.com/spiderhan/ti99-motherboard-explorer/actions/workflows/tests.yml)

An interactive, clickable picture of a real TI-99/4A motherboard, for learning how the console works and for fault-finding with a multimeter and an oscilloscope.

**Try it in your browser:** https://spiderhan.github.io/ti99-motherboard-explorer/

![The explorer, showing the board photo with every chip drawn over it, the test TV and the scope](docs/screenshot.jpg)

The board is a UK (PAL) console, board number 1039026-5, drawn from photos of the author's own board.

## What it does

- **Click any chip** to see what it does in plain English, its pinout, its power pins and where to probe it.
- **A real console runs inside the page.** A TMS9900 emulator boots the console's own ROMs to the title screen and into TI BASIC. Chips glow when the processor uses them.
- **Pull a chip or switch off a supply** and see what the TV does. The result is worked out, not scripted.
- **Break a chip pin.** Lift a leg, or short it to ground or to +5 V, and switch on to see what the fault does (for example, a lifted video RAM leg garbles every letter). Pins the simulation cannot work out yet say so.
- **Every leg is drawn in its real place.** Pick a leg to see what it is joined to, with lines across the board to the other end.
- **Scope view.** Pick a processor or clock pin and see its signal over time, like a two-channel oscilloscope.
- **"What's inside"** drawings of the small 74LS logic chips, with a "Try it" switch to flip inputs and watch the outputs.
- **Underside view.** The solder side photo, lined up with the top view: each pad sits exactly under its leg, so nothing moves when you flip (press F, or use the Flip button in bench mode). Writing on the photo reads backwards.
- **Bare board and Draw, for tracing tracks.** Press H (or Bare board) to hide every label and badge and see just the photo. Press D (or Draw) to draw straight lines over the photo as you follow a track: click to add points, double-click to finish; points snap to legs. Lines are kept in your browser and show faintly on the other side.
- **Picks up where you left off.** Close the page and open it again: the side, zoom, Bench mode, Bare board, the pen (even a half-drawn line), the open pop-up and any broken pins come back. "Start fresh" under Key clears them and keeps your drawn lines.
- **Snapshot.** Press S (or Snapshot) for a picture of exactly the board view you see, with a caption naming the side, zoom, open chip and picked leg, ready to save or paste into a chat.
- **Repair log.** Press L (or Repair log) for a panel at the left where you write down each check you try: chip and pin, meter or scope setting, what you saw, and Good, Bad or Not sure. Logged pins get green, red or amber rings on the board, Find a fault adds its answers, and you can print the log, save a copy, copy it as text or open a saved copy. It is kept only in your browser and never sent anywhere.
- **A "To confirm" checklist** of facts that still need checking on a real board.

## Load your own console ROMs

The console's ROMs belong to Texas Instruments, so **they are not included here** and never will be. You need your own copy.

1. Find `ti99_4a.zip` in your MAME `roms` folder (it is the same file MAME uses).
2. Open the explorer and press **Load console ROMs** in the Test TV box, or drop the zip onto the TV.
3. Press **Switch on**. Click the TV screen, then type. Alt works as FCTN.

The zip is read inside your browser. Nothing is uploaded anywhere. The page remembers the ROMs in that browser only, so you do not have to load them again next time.

## Run it on your own computer

You do not need to install anything.

1. Download this project (the green **Code** button, then **Download ZIP**) and unzip it.
2. Open `index.html` in Chrome, Edge or Firefox.

If your browser will not load the page from a file, start a small web server in the folder and open the address it gives you. For example, with Python: `python -m http.server`, then open http://localhost:8000.

The page fetches its fonts from Google Fonts. Without an internet connection it still works, in a plain font.

## Run the tests

You need [Node.js](https://nodejs.org/) version 22 or newer. In the project folder:

```
node tests/run-all.js
```

It checks the page script, the pin data, the wiring list, the emulator's pin states, the scope, the gate drawings and the underside view. It should end with `ALL CHECKS PASSED`. The tests do not need the console ROMs. GitHub runs the same checks on every push and pull request; the badge at the top shows the latest result.

`tests/nets_test.js` can also rebuild the wiring list from Rob Krenicki's KiCad files and compare it with `nets.js`. Put his repository in `ref/TI99-Motherboard` (or pass the folder as an argument) to turn that part on. Without it, that part is skipped.

## How sure is it?

Please read this before using it on a real board.

- Anything not checked against a source is marked with a **?** and listed in the "To confirm" checklist on the page.
- **The wiring list is not confirmed.** It comes from a schematic redraw whose author warns it has errors, and that drawing is of the US console. It has been compared pin by pin with TI's own schematic (907 pins: 839 agree, 12 differ, 24 could not be read, 32 are not drawn by TI), and the page shows the result on every pin. Two drawings agreeing is still not the same as a meter reading on a board.
- The emulator works at the level of whole chips. Breaking a pin works on the data and address lines, supplies, clocks, a few control lines and the video RAM; other pins are not worked out yet. Timing is approximate. The scope draws perfect square edges and plain high and low levels.
- Board revisions differ. Your board may not match this one.

## Files

| File | What it is |
|---|---|
| `index.html` | The page: layout, styles and the page script |
| `core.js` | The console model: TMS9900 processor, video chip, GROMs, sound chip, TMS9901, memory and supplies. Has no page code, so it can be tested in Node. |
| `pins.js` | Pin tables for every chip, each with its source |
| `nets.js` | The wiring list, built from Rob Krenicki's KiCad redraw by `tools/kicad-netlist.js`. Do not edit by hand. |
| `crosscheck.js` | The wiring list compared with TI's own schematic, built from `docs/crosscheck/` by `tools/build-crosscheck.js`. Do not edit by hand. |
| `sams.js` | What the SAMS Computerfacts manual prints for a working console (logic-probe reading, voltage, scope picture notes) for each chip pin, as text only. Built from `docs/sams/` by `tools/build-sams.js`. Do not edit by hand. |
| `passives.js` | Where the small parts (resistors, capacitors, coils, diodes, transistors) sit on the owner's board photo, found from SAMS's photo pages, with how sure each place is. Built by `tools/passives/build-passives.js`. Do not edit by hand. |
| `breaks.js` | Break a chip pin: turns a broken leg into faults for `core.js`, using the wiring list, plus a plain-English line saying what it does |
| `board-top.jpg`, `board-bottom.jpg` | The board photos, straightened to line up with the drawing |
| `tests/` | The checks. Run `node tests/run-all.js`. |
| `tools/` | The scripts that build the wiring list and the cross-check, and the photo line-up data |
| `photos/` | The original board photos. `19859.jpg` (top) and `underside-1.png` (underside) are the ones the straightened photos were made from; `tools/fit-underside.py` uses the underside one. |
| `docs/crosscheck/` | What was read from each sheet of TI's schematic, pin by pin |
| `docs/sams/` | What was read from the SAMS logic chart (`logic.json`) and voltage and scope pages (`volts.json`) |

## Sources

- **Rob Krenicki's KiCad redraw** of the console schematic (based on HackMac's): https://github.com/rkrenicki/TI99-Motherboard. Source of the wiring list and the part numbers (U numbers).
- **TI's own console schematic**, 600 dpi scan: https://archive.org/details/ti-99-4-a-schematics. Not included here; download it from there.
- **SAMS Computerfacts, TI-99/4A** (1984), for probe points and for what a working console shows (its Logic Chart, voltages and scope pictures, read into `sams.js` as facts only; no pictures from the manual are used): https://archive.org/details/ti994a-technical-manuals
- **Thierry Nouspikel's TI-99/4A Tech Pages**: https://www.unige.ch/medecine/nouspikel/ti99/titechpages.htm
- Chip datasheet sources are listed in `pins.js` and shown under each pinout on the page.
- The idea came from antirez's Commodore 64 hardware simulator: https://github.com/antirez/c64-hw-simulator

## Licence

- The code, the page and the board photos are under the **MIT licence**: see [LICENSE](LICENSE).
- `nets.js`, `crosscheck.js` and `docs/crosscheck/` are built from Rob Krenicki's schematic, so they stay under **Creative Commons Attribution-ShareAlike 3.0**, the same licence as his work. See [NOTICE.md](NOTICE.md).

This is a hobby project. It is not made by, or connected with, Texas Instruments. TI-99/4A is a name of Texas Instruments.
