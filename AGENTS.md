# Notes for AI agents

Read this first. It covers this repo and its sister project, [Draw](https://github.com/madebypaul/Draw).

## Where things stand

Both plugins are live in Claude's plugin directory. The next job is to make both of them much better.

| Plugin | Where | Status |
|---|---|---|
| Edit, in the chat | `chat/` in this repo | **Live**, 0.1.4. This is what people get when they add Edit from the directory. Photos only |
| Edit, full editor | the rest of this repo | 1.2.0. Installed from GitHub, not in the directory. Photos and video, needs Node.js and ffmpeg |
| Draw | [madebypaul/Draw](https://github.com/madebypaul/Draw) | **Live**, 2.1.8. A drawing pad in the chat |

The two editors share the name `edit` but no code. Ask which one a request is about if it isn't clear.

## The chat plugins: `chat/` and Draw

Each one is a single `SKILL.md`. It holds short instructions and one block of HTML that Claude passes to the `show_widget` tool, which draws it in the conversation.

- **Size is speed.** Claude writes the whole block out each time it opens, so every extra character makes people wait. Draw is about 6 KB, Edit about 14 KB. Weigh each feature against that. `model: haiku` and `effort: low` are there for speed too.
- **It opens in the chat and nowhere else.** No local server, website, artifact or browser tab.
- **What the chat provides:** the Tabler icon font, colors such as `var(--surface-1)`, `app.attachFiles([file])` to put a picture in the message box, and `app.requestDisplayMode({mode:'fullscreen'})`.
- **Where it works:** the Claude desktop app. Cloud chats on the web have no `show_widget`, so the skill says so instead of opening.
- **In Draw, Done is not Send.** Done only puts the pen away. The pen starts red.

### Known gaps in the chat editor

- Saving means right-clicking the finished photo, because download code was refused.
- No full-screen button. Draw has one.
- No video, background or object removal, filters, drawing on the photo, or blur.
- iPhone HEIC photos may not open.
- Right-click saving hasn't been confirmed in a real chat yet. Ask the owner to try Save and Send there after any change, because a test page can't prove it.

## The full editor

The README has a table of what each file does. New edits go in `app/ops.mjs`. The original file is never changed, and nothing is uploaded.

## Test

Full editor (needs ffmpeg):

    node --test test/*.test.mjs

Either plugin, from the folder above it:

    claude plugin validate ./<folder> --profile directory

Chat editor, on a local page:

    node test/chat-page.mjs

Add `?start={"brightness":15,"ratio":"1:1"}` to the address to open it with settings filled in, as Claude does. The page has no `app`, so Send only shows its error message there.

For Draw, put the HTML block in a plain page with a stand-in for `app` and the color variables. Try both in light and dark, wide and narrow, and look at a screenshot.

## Getting an update approved

Every push to `main` can be picked up and scanned, and a version that passes goes live by itself. A refused version leaves the live one alone. These are the things that got versions refused:

- Pictures or fonts inside the plugin folder, including an icon file.
- Download code, or install and shell commands.
- Text that looks like a command, a web address, a setting, a file path or a variable. Color names starting with `--bg` were one suspect.
- Code style. The version that passed avoids `function name(){`, `let`, `?.` and `...`. Which of these mattered is unknown, so keep the style of the live files.
- Changing the wording of a `SKILL.md` that has a code block. This got a Draw update refused, so settle the words before pushing.

The scan doesn't say which word it matched. Change one kind of thing at a time. The description must match what the plugin does. Don't rename or delist either plugin, because the name may not come back.

## Working rules

- Talk through a change with the owner before building it. Ask before every push.
- Bump `version` in `plugin.json` with every change to a plugin.
- The only credit is `madebypaul`: in files, commits and pull requests. No co-author or "generated with" lines.
- Keep the READMEs short and clean, and true to what the plugin does.
- Edit is under [FSL-1.1-MIT](LICENSE) on purpose. Draw is MIT. Don't change either without asking.
- After a release, update the owner's installed copy in `~/.claude/skills/` so it matches. `draw` there is the live Draw, and `edit` is the full editor.
