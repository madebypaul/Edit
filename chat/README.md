# Edit

Edit is a simple photo editor that opens inside your Claude chat. Type `/edit`, open a photo, change it by hand, and save a copy. Your original photo is never changed.

## Try asking

- "Edit"
- "Make my photo a bit brighter and crop it square"
- "Put HAPPY BIRTHDAY on my photo"
- "Make my photo black and white"

Claude opens the editor with those changes ready. They are applied when you open your photo, and you can adjust them.

## What it does

- Crop to any shape, or to 1:1, 4:5, 16:9 or 9:16
- Turn and flip
- Change brightness, contrast, color and warmth
- Add text, then drag it where you want it
- Undo, redo, compare with the original, and start over
- Save a copy, or send it to Claude

It doesn't edit video, remove objects or backgrounds, or use AI to change photos.

## What it needs

The Claude desktop app. It can't open in a plain terminal window, because there is nowhere to show the editor. There is nothing else to install.

## Privacy

Edit has no server and collects no data. Your photo is opened and changed inside the editor, on your device. Claude sees it only if you press **Send to Claude** and then send the message.

## If something goes wrong

- **The editor doesn't open:** check that you are in the Claude desktop app, then type `/edit` again.
- **Your photo doesn't open:** use a JPG, PNG or WebP. iPhone HEIC photos may need to be exported as JPG first.
- **You can't find the saved copy:** look in your Downloads folder for a name ending in `-edited`. If it isn't there, press **Send to Claude**.

## Help

Questions, problems or security concerns? [Open an issue](https://github.com/madebypaul/Edit/issues). Issues are public, so leave out private photos and details. For a security problem, just say you found one and ask how to share the details privately.

## License

[FSL-1.1-MIT](LICENSE). Free to use, change and share, but not to offer in a competing commercial product or service. Each version becomes MIT two years after its release.
