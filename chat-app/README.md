# Edit and Draw as one app inside Claude

A private test, not in the directory yet. One small server hands Claude two finished pages, so nothing has to be written out each time they open. It keeps nothing and never sees a photo or a drawing.

| File | What it does |
|---|---|
| `edit.html` | The photo editor |
| `draw.html` | The drawing pad. Send writes the drawing out as words, because Claude takes only text from an app |
| `server.js` | The server, with a gap for each page |
| `build.mjs` | Puts them together as `worker.mjs` |

The light and color code in `edit.html` matches `website/public/js/tone.js`, and the pad matches `website/public/js/draw/`. Change both.

## Test

    node build.mjs
    node test/host.mjs

Then, in a second window:

    node test/draw.mjs 820
    node test/touch.mjs
    node test/edit.mjs 390

These need Playwright. `host.mjs` stands in for Claude. Not tested yet: real Claude, real iPhones, real iPads.
