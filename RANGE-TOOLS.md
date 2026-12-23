# Position Range Alert — v0.4.0

A standalone, local Chrome Manifest V3 extension for Texas Hold'em. This is
a module of the larger Poker HUD project. No Python server or database
changes are required.

## Upgrading from an earlier version

Export your range profiles as a backup. Extract the new ZIP to a temporary location.
Copy the contents of its PokerRangeAlert folder over the files in the original
installed extension folder. Click Reload for the same extension in
chrome://extensions and refresh your PokerNow tab. Loading a different folder
may create a separate installation and require importing your backup.


## Install in Chrome (Windows)

1. Download and extract the ZIP file. Keep the extracted folder.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the extracted **PokerRangeAlert** folder
   (the folder containing manifest.json).
5. Pin the extension using Chrome's puzzle-piece icon; click the extension icon.
6. Select the number of **dealt-in** players and a position. Click grid cells or
   enter notation, apply it, then click **Save range**. Repeat for each position.

The tool starts with no preselected hands. Ranges are independent for each
player count and position; saving an empty range is valid.

## Range inputs

- `AA, AJs, AJo` — explicit hand classes.
- `AK` — both suited and offsuit.
- `77+` — every pair from 77 to AA, inclusive.
- `ATs+` — ATs, AJs, AQs, AKs.
- `A2s-A5s` — A2s through A5s, inclusive.
- `KQs:50` — store a 50% frequency. The alert matches whenever the configured
  frequency is positive. The RNG is independent of configured weights.
- Combine tokens with commas, newlines, spaces or semicolons.
- Unrecognized notation is reported; it is not silently saved.
- Toggle matrix cells with a 1–100% paint weight.
- Export/import all saved profiles as JSON in the extension's own format.
  Existing equity-calculator range files have not been inspected or integrated.

Use the "Test a hand" form to check the active draft locally. Enter rank then
suit (`As`, `Jh`, `Td`, `2c`; `10c` and suit symbols also work). Test output
is based on the draft, whereas live monitoring uses only saved ranges.

## Position labels

Positions follow clockwise order from the dealer. Heads-up uses BTN/SB and BB.
For six-handed games the positions are BTN, SB, BB, UTG, HJ and CO.
For ten-handed games they are BTN, SB, BB, UTG, UTG+1, UTG+2, MP, LJ, HJ, CO.
These are explicit conventions, not estimates of a player's strategy.

## Live monitoring

PokerNow's published Terms of Service restrict scraping without express written
permission. Check the requirements at https://network.pokernow.com/service_terms .
Only enable the live adapter if you have that permission AND range assistance is
allowed for the game. The extension defaults to offline mode and does no live
page extraction while it is off.

With valid permission:
1. Tick the authorization box and enable live alerts in the extension.
2. Open/refresh an authorized PokerNow Hold'em game.
3. When two visible hero cards and a position are recognized, a short two-tone
   chime plays once per matching deal. There is no on-table match banner.
   If the range is missing or unmatched, the extension stays silent.

## Audible alert and RNG

- In the extension popup, **Sound & randomizer** provides sound enable/disable,
  a volume slider, Test sound, automatic RNG enable/disable and a manual RNG
  preview.
- The only on-table overlay is a 27 × 25 pixel RNG button in the top-right.
  It displays just a uniformly generated integer from 1 to 100. It rolls on
  startup, then again on your detected turn; click it to roll manually.
- Automatic rolls are triggered by a transition into your turn, a new hand or
  a new street while the turn marker is active. Other table mutations should
  not change the value. Position/range matching remains independent and preflop
  only. A configured positive weight triggers a chime regardless of the RNG.
- Alerts now use a bundled two-tone WAV in Chrome's offscreen extension audio
  document. Test sound uses the same playback route as a live matching hand.
  The new offscreen permission is for sound only. If this route fails, the
  previous game-tab WebAudio chime is used as a fallback; a click in the game
  tab may be required for that fallback.
- The card reader recognizes additional rank/suit text, CSS suit classes and
  visible accessibility labels. It also handles a dealer marker outside the
  player seat when the nearest seat is unambiguous. Uncertain positions do
  not trigger an alert.
- Automatic turn detection no longer requires parsed hole cards. It uses the
  visible hero decision-current marker or two distinct enabled action controls
  (for example, Fold and Call), ignoring hidden, disabled, and recognized
  pre-action controls. An explicit other-player marker overrides ambiguous
  action controls. Brief control disappearance is debounced. The auto-RNG is
  still experimental because actual live site markup was not available.
- Hover over the badge to see its current turn signal.
- If a turn is missed, open the extension while your actual betting buttons
  are visible and click **Copy live diagnostics**. Send that report to the
  developer so the remaining selector mismatch can be identified. Reports
  include signal names/booleans, recognized action categories, roll counters,
  cards-read count, detected position/player count, whether that saved range
  matched, and playback status/counters. Never share player names, cards,
  session IDs, amounts, or page URLs.
- If Test sound works but live alerts do not, check the report's range.reason:
  cards-not-recognized, position-not-recognized, no-saved-range, not-in-range
  and matched distinguish detection failures from playback failures.
- Manual RNG does not depend on turn marker recognition. No poker actions are
  automated.

The adapter is experimental: it uses visible DOM markers and clockwise seat
geometry. It does not access opponents' card values, intercept network events,
use private game state, or place any actions. It will not guess if the dealer
marker is missing or seat geometry is ambiguous. It freezes the first stable
recognized position for a deal and suppresses repeat pulses on that same deal.
An exact repeat of the same two cards without an observable hand boundary may
not be recognized as a new deal.

The adapter is based on documented public DOM conventions, not on inspection of
a current live game. PokerNow changes may break selectors, and unusual game
variants or tables with sitting-out/dead-button/straddle or unusual seat-layout
conditions may make position detection unreliable. Verify the status on an
authorized play-money test game before relying on it. When the position is
wrong, disable alerts and send a sanitized screenshot or fixture of the visible
seat, button, and card markup for correction. Do not send session tokens or
opponents' concealed information.

A demo table is included under tests/fixture.html for visual verification.
The Node tests validate range, position, and the synthetic adapter inputs.
No real PokerNow table and no installed browser extension were tested in the
development environment (the Chrome binary was unavailable).

## Layout

- manifest.json — Chrome MV3 manifest
- engine.js — hand normalization, range parser, combo coverage, position mapping
- popup.html / popup.js / popup.css — matrix, profile editor, tester, preferences
- table-adapter.js — experimental authorized visible-table reader
- background.js / offscreen.html / offscreen.js / chime.wav — extension-local alert playback
- audio.js — game-tab fallback chime and browser audio unlocking
- decision.js — uniform RNG and decision-edge tracking
- content.js — compact RNG display, sound triggers and hand deduplication
- tests/ — repeatable Node tests and synthetic browser fixture

## Developer tests

Run from inside the extension directory with Node installed:

    node tests/engine.test.js
    node tests/adapter.test.js
    node tests/decision.test.js
    node tests/audio.test.js
    node tests/content.test.js
    node tests/background.test.js

To verify the mock table in Chrome, open tests/fixture.html as a local file.
The result should read "ALL FIXTURE TESTS PASSED".

## Scope

Automated hand importing, database connection and HUD statistics are
intentionally postponed to later modules. No remote data storage or transmission
is implemented. This module stores only your selected ranges and preferences
in Chrome's local extension storage.
