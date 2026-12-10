# Credits and other licences

## The wiring list: Rob Krenicki's KiCad redraw

`nets.js`, `crosscheck.js` and the files in `docs/crosscheck/` are built from:

- **TI99-Motherboard** by Rob Krenicki: https://github.com/rkrenicki/TI99-Motherboard
  (commit 2e372747cffcc4bcb9563294dd618441fbefeabe), which is itself based on
  HackMac's KiCad schematics.
- Licence: **Creative Commons Attribution-ShareAlike 3.0**,
  https://creativecommons.org/licenses/by-sa/3.0/ (as stated in that repository's README).

What was changed: the KiCad schematic files were turned into a pin-to-pin wiring list
by `tools/kicad-netlist.js`, keeping only the connections, part values and part numbers.
That list was then compared by hand with TI's own schematic, pin by pin; the readings are
in `docs/crosscheck/` and the result is `crosscheck.js`.

These three are shared under the same licence, CC BY-SA 3.0. The rest of this repository
is under the MIT licence (see LICENSE).

The author of the redraw warns that it contains errors. Treat every connection as unconfirmed.

## Not included

- **The console ROMs and GROMs** belong to Texas Instruments. They are not in this
  repository. Each user loads their own copy in the browser.
- **TI's schematic** is not included. It can be read at
  https://archive.org/details/ti-99-4-a-schematics
- **Fonts** (Barlow Condensed, IBM Plex Sans, IBM Plex Mono) are loaded from Google Fonts
  when the page opens. They are not stored here.

TI-99/4A, TMS9900 and the other chip names are names of Texas Instruments and other
makers. This project is not made by, or connected with, any of them.
