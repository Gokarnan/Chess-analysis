# Chess Analyzer

## Setup
The Stockfish 19 lite single-threaded engine is included in `engine/`. No internet or downloads needed.

## Run (offline)
Browsers block engine workers on double-clicked files, so serve the folder locally:
- Windows: `start.bat`  • Mac/Linux: `sh start.sh` (both need Python 3)
- Then open http://localhost:8000
- Android: run `python -m http.server 8000` in this folder with Termux.

## Test checklist
In two-player mode, after each move check the best move, evaluation, bar and icon. Then check undo/redo (computer mode undoes both sides), castling, en passant, promotion, checkmate, stalemate, PGN export then import, FEN import, and a phone-width window. Turn off Wi-Fi and reload.

## Notes
`chessgame.js` (rules) comes from the Stockfish.js repository, used in place of chess.js. GPLv3: see Copying.txt.

## Visual polish update
- Board pieces are now individually drawn vector SVGs, so they stay crisp and consistently aligned on phone and desktop screens.
- Move-quality badges use custom vector emblems rather than emoji/font characters.
- Moves animate into their destination; captures get a short impact-ring effect.
- The checked king pulses, and checkmate triggers a board-centred reveal.
- Animations are local CSS/SVG effects and work offline; Stockfish and the chess rules are unchanged.
