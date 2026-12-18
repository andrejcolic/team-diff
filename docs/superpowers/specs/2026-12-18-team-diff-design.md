# Team Diff — Design

## Intent
A standalone Windows `.exe` application for League of Legends custom games with friends. Takes a screenshot of a custom lobby (where player names and ranks are visible), extracts players and ranks locally via offline OCR, sorts them by rank into 5 skill-matched pairs, splits each pair across Blue and Red teams with randomized but rank-balanced sides, and assigns a random role to each matchup.

## Approaches Considered
1. **Electron + local offline OCR (`tesseract.js` + bundled `eng` traineddata) packaged with `electron-builder` (Chosen)**
   - Works 100% offline, no API keys, no external Tesseract installation required, easy `Ctrl+V` / drag-and-drop UI, builds a portable Windows `.exe` for GitHub Releases.
2. **Python + PyInstaller**
   - Python 3.14.6 is bleeding-edge and many OCR/ONNX packages lack prebuilt wheels, risking build failures.
3. **Online AI Vision / Web Scraping**
   - Cannot ship secret API keys in a public GitHub `.exe`; scraping breaks on anti-bot changes.

## Core Rules
- **Ranks:** Unranked (0) through Iron IV..I, Bronze IV..I, Silver IV..I, Gold IV..I, Platinum IV..I, Emerald IV..I, Diamond IV..I, Master, Grandmaster, Challenger.
- **Pairing:** Sort 10 players descending by rank -> 5 matchup pairs `(0,1), (2,3), (4,5), (6,7), (8,9)`.
- **Team Split:** Each pair is split (one Blue, one Red) — matchups are never on the same team. Sides are chosen randomly among splits that keep total team rank difference minimal (or within tolerance) so teams vary on reroll without becoming lopsided.
- **Roles:** All 5 roles (`Top`, `Jungle`, `Mid`, `ADC`, `Support`) are shuffled and assigned 1-to-1 to the 5 pairs.
- **Editable Table:** Users can paste (`Ctrl+V`) or drop/select a screenshot, review/edit extracted names and ranks, reroll teams/roles, and copy formatted output for LoL chat / Discord.
