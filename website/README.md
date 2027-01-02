# /edit and /draw on the web

The photo editor at [editingtool.app](https://editingtool.app), and a drawing pad at [editingtool.app/draw](https://editingtool.app/draw). Type what you want and the photo changes, or use the tools by hand. It all runs in the visitor's browser.

This is separate from the two plugins in this repo and shares no code with them.

| File | What it does |
|---|---|
| `public/index.html`, `public/app.css` | The page and its styling |
| `public/js/app.js` | Buttons, panels, touch, saving |
| `public/js/engine.js` | Paints the photo and everything on it |
| `public/js/tone.js` | Filters and sliders |
| `public/js/say.js` | Turns typed words into edits. No AI |
| `public/js/brain.js` | Runs the background and erase models |
| `public/draw.html`, `public/js/draw/` | The drawing pad at /draw |
| `public/_headers` | Security rules the host sends |
| `tools/` | How the icons, share picture and smaller models were made |

## Run it

The AI models are too big for GitHub, so fetch them first:

    node get-big-files.mjs
    node serve.mjs

Then open http://localhost:8099.

## Test

`words.mjs` needs only Node.js. The others need Playwright and `serve.mjs` running. Run them from this folder:

    node test/words.mjs
    node test/edit-and-save.mjs

Not tested yet: Safari and real iPhones.

## Put it live

It's a Cloudflare Worker named `editingtool` that only serves the files in `public`, with the rules from `_headers`.

Licences for the models, fonts, icons and photos are in `public/licences.txt`.
