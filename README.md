# RB40 Studio

A web app that customizes the **Raven Boy RB40** (40%, tri-mode) over USB or Bluetooth: keys, layouts, macros and lighting.
Settings are written to the keyboard itself, so nothing has to keep running afterwards.

## Use it

1. Plug the keyboard in with a USB data cable, or connect it by Bluetooth. The 2.4G receiver is untested.
2. Open the app in **Chrome or Edge** on a computer (Firefox and Safari have no USB keyboard access).
   The build is a single file, `dist/index.html`, which also works when opened straight from disk.
3. Press **Connect** and choose RB40. The first connection saves a backup called "Before using this app".

**Try the demo** shows every screen without a keyboard.

## What it does

- **Keys**: change any of the 42 keys on six layers, including Fn keys, shortcuts, tap-hold keys and the optional knob, with undo.
- **Layouts**: put a second full layout on the keyboard and switch with a key press, or keep any number of setups in the
  browser (or as files) and load one onto the keyboard with a click.
- **Presets**: Standard and Gaming come with the app (`src/presets`, ordinary setup files), alone or both at once, switched by
  holding right Space and pressing AltGr (the key in the ↑ position).
- **Lights**: one colour with brightness, or an effect with speed.
- **Battery**: the level is shown as filled columns on screen. A switch on the Lights page can also show it on the keyboard
  in wired mode, as one colour from red to green, while the app is open. That colour is never stored in the keyboard.
- **Macros**: 16 macros of text, keys, shortcuts and pauses. Text is converted for a German or US Windows layout.
- **Test**: keys light up on screen as you press them. The same tester sits beside the key editor.

## Confirmed on a real RB40, and not

Read from a real keyboard (USB ID `28E9:CB6F`) on 23 December 2026:

- VIA protocol 12 on the raw HID interface (usage page `FF60`, usage `61`), 6 layers of 4 x 11, 16 macros in 2220 bytes
- brightness, effect, speed and one colour on VIA channel 3
- it does not answer Vial commands

Reported by the owner on the same day: the app works over Bluetooth too.

Battery: value 5 of channel 0 read 75 while Windows showed 76% over Bluetooth. Value 1 of that channel read 0 on the cable and
1 on Bluetooth, one reading each. The app takes these as battery level and connection.

Not confirmed yet:

- the battery level while charging, which may read higher than it is
- that **writing** works and survives unplugging (keys, lights, macros, knob)
- that "Go to layer" keys behave as they do in QMK, which the second layout relies on
- the effect names, taken from other keyboards with the same USB vendor ID
- whether it reports switch presses over USB. If it doesn't, the tester uses the key presses the browser sees,
  so keys that send nothing can't light up.
- the maker's own keycodes, `0x7E00` and up. Names with a question mark are guesses from the shop's layout picture.

There is no per-key colour: no command for it was found on this keyboard.
Lighting single columns, or showing the battery with the app closed, would need different firmware. No source code for the RB40's
firmware was found.

## Develop

```
npm install
npm run dev        # local server
npm test           # protocol, keycodes, macros, setups
npm run test:e2e   # builds, then drives the page against a fake USB keyboard (needs Playwright with Chromium)
```

`src/hid` talks to USB (and holds the demo keyboard), `src/protocol` has the VIA commands, keycodes and macro format,
`src/rb40.ts` describes this keyboard, `src/setup.ts` handles backups and layouts, and `src/ui` is the interface.
The app never sends the reset, bootloader or firmware commands.
