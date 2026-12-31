---
name: edit
description: Open a local editing page for photos and videos, and make edits from plain-English requests that show up on it live. Use when the user types /edit, or asks to trim, crop, resize, rotate, speed up, compress, caption, recolor or convert a photo or video file.
argument-hint: "[file] [what to change]"
allowed-tools: 'Bash(node "${CLAUDE_PLUGIN_ROOT}/app/edit.mjs" *), Read(~/Edits/**), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/app/edit.mjs" *)'
---

Request: $ARGUMENTS

Do every edit with this tool. It prints JSON.

    node "${CLAUDE_PLUGIN_ROOT}/app/edit.mjs" <command>

## Steps
1. **Open the page first, before anything else**, even with no file: `open "<path>"` if they gave a file, otherwise `page`. If there is no request, stop there: say in one or two sentences that the page is open, they can drop in a photo or video (or click "Try the sample photo") and edit by hand, or tell you what to change.
2. If the result lists something `missing` (or `node` itself isn't found), say what and why in one sentence, give the `install` command, and **ask before installing**. Never install without a yes.
3. Turn the request into edits, in the order they should happen, and apply them in one go. Write each edit's name, then its settings as `name=value`:

       node "${CLAUDE_PLUGIN_ROOT}/app/edit.mjs" apply trim start=10 vertical text text="Hello there" position=top

   Long videos take a while: use a 10-minute timeout.
4. Say in a sentence what changed and where the new file is (`current.file`). Pass on any `warnings`.

Later messages ("now make it brighter") are just another `apply`. If Claude Code asks for permission, the user can choose "don't ask again" for this command. The user may also edit on the page, so run `status` first if you need the current size or length.
For a thumbnail from a video, `frame <seconds>` saves that moment as a new photo to edit.
Also: `page` (shows the page again), `sample`, `check`, `undo`, `redo`, `goto <version>` (0 is the original), `stop`.

## Edits
Times are seconds or `1:30`. Negative times count from the end.

| op | settings |
|---|---|
| fix | none. Measures light, color and loudness, and corrects what is off. Use it for "fix this" or "make it look better" |
| export | `for`: youtube, tiktok (also Reels and Shorts), instagram, square, thumbnail (photos only). `mode` and `focus` as in vertical |
| sound (video) | `volume` in percent: 0 mutes, 200 doubles |
| trim (video) | `start`, `end`: the part to keep |
| cut (video) | `start`, `end`: the part to remove |
| silence (video) | `min` seconds 0.6, `threshold` dB -35 (raise it, e.g. -25, for noisy rooms), `pad` 0.1 |
| speed (video) | `factor`: 2 is twice as fast, 0.5 is half speed |
| vertical | `mode`: fill (crops), blur, bars. `focus`: center, left, right, or 0 to 100 across |
| crop | `aspect=1:1` with `focus` center/left/right/top/bottom, or `x`, `y`, `width`, `height` in pixels |
| resize | `width` and/or `height`, or `percent`. `mode`: fit, fill, stretch |
| rotate | `degrees`: 90 (right), -90 (left), 180 |
| adjust | `brightness`, `contrast`, `saturation`, `warmth`: -100 to 100. "A bit" is about 15 |
| text | `text`, `position` (top, center, bottom-left...) or the middle of the text as `x`, `y` in percent, `size` small/medium/large or a number (percent of the shorter side), `color`, `background` true/false. Video: `start`, `end` |
| captions (video) | `text="0:00 - 0:03 Hello\n0:03 - 0:06 Welcome"`, or `file` (an .srt path). Same `position`, `size`, `color`, `background` as text |
| compress | `level` light/medium/strong, or `targetMB` |
| convert (photo) | `format` jpg/png/webp. Videos are always MP4 |

## Rules
- Only edit through this tool. Never write to the user's original file, and never upload anything.
- After `fix`, tell the user what it found, from `label`. It only measures, so on a photo look at `current.file` with Read, and if a tint or the light is still off, finish it with `adjust`.
- If a request isn't in the table (removing or adding objects, changing backgrounds, restyling, sharpening, music, joining clips, writing captions from speech), say it isn't possible yet. Don't approximate it without saying so.
- If the tool returns an `error`, tell the user what it says. Don't claim the edit worked.
- To choose a crop or check a result, look at the photo with Read. You can't watch video, so say when a choice was a guess.
- Text added before a crop can get cut off. If that happens, `goto` the version before the text, crop, then add it again.
- The user may not be technical. If they need to do something, give one step at a time.
