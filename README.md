# INK

A landscape, nine-level timing game about drifting ink and chain reactions.

## Play locally

Open `index.html` in a modern browser, or serve the repository root with `python -m http.server 8000` and open `http://localhost:8000`.

Tap the round button (or press Space) when a transparent blob or its tail touches solid ink. Capture enough blobs to advance; a missed tap ends the run.

## Source

- `index.html` — responsive game interface and styling
- `game.js` — canvas rendering, water, animation, and controls
- `engine.js` — gameplay, movement, collision detection, and chain reactions

No package installation or backend is required. The root can be served as a static website.
