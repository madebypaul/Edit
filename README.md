# Edit

[![License: FSL-1.1-MIT](https://img.shields.io/badge/license-FSL--1.1--MIT-c15f3c)](LICENSE)

Edit photos and videos with Claude. There are two versions:

| | Edit | Edit, full version |
|---|---|---|
| **Opens** | Right in your Claude chat | On a page in your browser |
| **Edits** | Photos | Photos and videos |
| **Get it** | Look for **Edit** in Claude's plugin directory | [Install it](#install) in Claude Code |
| **Needs** | The Claude desktop app | Claude Code, Node.js and ffmpeg |

The one in the directory has [its own page](chat/README.md). The rest of this page is about the full version.

## The full version

Type `/edit` and a page opens in your browser. Drop in a file, then edit by hand or tell Claude what you want. Both work on the same file, and the page updates as you go. No file yet? Click **Try the sample photo**.

Everything happens on your computer. Nothing is uploaded, and your original file is never changed.

## Install

In Claude Code, type:

    /plugin install edit --marketplace madebypaul/Edit

Then type `/edit`.

## Try asking

- "Fix this photo"
- "Cut the first 10 seconds and make it vertical"
- "Get this ready for TikTok and put SUMMER SALE at the top"

## On the page

- **Fix it** measures the light, color and loudness, and corrects what is off.
- **Export** in one click for YouTube, TikTok, Reels, Shorts, Instagram and thumbnails.

- **Trim** on a timeline that shows the pictures and the sound.
- **Crop** with a box, and drag to choose what stays in view.
- **Drag text** where you want it, and choose when it shows.
- **Color** sliders that preview live, plus sound, rotate, resize, speed, captions and compress.
- **Before / after** slider, undo and redo, every version kept, and download.

## What it does

- **Video:** trim, cut, crop, resize, rotate, make vertical, change speed, compress, cut silences, adjust color, add text and captions you provide. Saves as MP4.
- **Photo:** crop, resize, rotate, compress, convert (JPG, PNG, WebP), adjust brightness, contrast and color, add text.

It doesn't use AI image models, so it can't remove backgrounds or objects. It also can't sharpen, add music, join clips, draw emoji, or write captions from speech. It says so when asked.

## What it needs

[Node.js](https://nodejs.org) 18 or newer, and [ffmpeg](https://ffmpeg.org) with text support (on a Mac, `brew install ffmpeg-full`). `/edit` checks for them and asks before installing anything.

## Good to know

- Files are kept in the `Edits` folder in your home folder: a copy of the original plus one file per version. To free up space, delete a project's folder there.
- Every version is made from the original, so quality doesn't drop with each edit.
- Edited photos don't keep hidden camera details such as date and location. Edited videos may.
- iPhone HEIC photos should work on a Mac. Elsewhere, export them as JPG first.
- After `/edit`, you can keep typing changes. The first time, Claude Code may ask permission to run the editor: choose "Yes, and don't ask again".
- The page closes down an hour after it was last used. Type `/edit` to start it again.

## Privacy

Edit reads only the photos and videos you open. It keeps its copies on your computer until you delete them, and it doesn't collect or send anything. If you ask Claude to look at a photo, Claude sees it as it would any file you share with it.

## Help

Questions or problems? [Open an issue](https://github.com/madebypaul/Edit/issues). Issues are public, so leave out private photos and details.

## For developers

The editor in Claude's directory is in `chat/`. AI agents should start with [CLAUDE.md](CLAUDE.md).

| File | Job |
|---|---|
| `skills/edit/SKILL.md` | What Claude reads |
| `app/edit.mjs` | The command Claude runs |
| `app/server.mjs` | The local page, on 127.0.0.1 only |
| `app/ops.mjs` | Every edit. Add new ones here |
| `app/fix.mjs` | Works out what "Fix it" should change |
| `app/render.mjs`, `app/media.mjs`, `app/font.mjs` | Building the ffmpeg run, reading files, fitting text |
| `app/project.mjs` | Versions and undo |
| `app/web/` | The page |

No packages to install. Run the tests with `node --test test/*.test.mjs`. To try the chat editor on a local page, run `node test/chat-page.mjs`.

The sample photo is by Rachel Michetti (CC0). The Inter font is under the SIL Open Font License, in `app/fonts/OFL.txt`.

## License

[FSL-1.1-MIT](LICENSE). Free to use, change and share, but not to offer in a competing commercial product or service. Each version becomes MIT two years after its release. The sample photo and the Inter font keep their own licenses, above.
