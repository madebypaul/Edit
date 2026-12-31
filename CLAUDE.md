# Edit: guide for the next AI agent

This repo holds two separate plugins, both named `edit`.

| | Small editor | Full editor |
|---|---|---|
| Folder | `chat/` | everything else |
| Does | Photos, inside the Claude chat | Photos and video, on a local page |
| Made of | One `SKILL.md`, no programs | Node programs and ffmpeg, no packages |
| Status | Published in Claude's plugin directory (0.1.4) | Installed from this repo only |

The directory refused the full editor because it contains programs. Don't mix the two: nothing from `app/` belongs in `chat/`.

## Before you push

- **Ask the owner before every push.** This repo is public, and auto-publish is on: a new version in `chat/` that passes the check can go live to everyone.
- Raise `version` in `chat/.claude-plugin/plugin.json` when anything in `chat/` changes. `.claude-plugin/plugin.json` is the full editor's version.
- Never rename the plugin or delist it. The name "edit" might not come back.

## The small editor

`chat/skills/edit/SKILL.md` has short instructions for Claude, then the whole editor in one `html` code block. Claude copies that block into the `show_widget` tool, so every extra character makes it slower to open.

Try it on a local page after each change, then in a real chat:

    node test/chat-page.mjs

Open the address it prints. Settings can be filled in, as Claude does: `?start={"brightness":15,"ratio":"1:1"}`. The page is only a stand-in for the chat: **Send** works only in the real one, and the icons load from the web.

### Getting past the directory check

An automatic check reads every file in `chat/`. It says what kind of problem it found, but not which words. Versions 0.1.0 to 0.1.3 were refused. What got through:

- **No download code.** Save shows the finished photo to right-click instead.
- **Script written like the published [Draw](https://github.com/madebypaul/Draw) plugin**: `const name=()=>{` and `var`. No `function name(){`, `let`, `?.`, `...` or `file:`. Which of these mattered isn't known.
- **No image or font files.** An icon counts as one when the text also names an image, and this text names `edited.jpg`.
- **No shell commands, web links or package names** in the instructions.

Remove what the check objects to. Don't disguise it. `claude plugin validate --profile directory chat` finds badly formed files, but it also passed the refused versions.

## The full editor

The README lists what each file does. Add new edits in `app/ops.mjs`. Test with `node --test test/*.test.mjs` (needs ffmpeg).

## Limits

- No AI models that make or change pictures, video or sound: the directory's policy doesn't allow them.
- Never change the user's original file, and never upload anything.
- Say plainly what the editor can't do, and never claim an edit that wasn't checked.
- Keep the text short, in plain words.

## Not yet tested

Right-click saving and Send inside the real chat, and iPhone HEIC photos.
