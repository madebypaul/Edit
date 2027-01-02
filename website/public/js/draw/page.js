// What the pad can do on a web page: save a file, and copy the picture.
const app = {
  can: {save: true, copy: !!(navigator.clipboard && window.ClipboardItem), say: false, see: false, grow: false},
  taken: 130, changed: () => {}, ready: () => {},
  save: async (b, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    return true;
  },
  copy: make => navigator.clipboard.write([new ClipboardItem({'image/png': make})])
};
addEventListener('load', () => { app.ready('page'); app.changed(true); });
addEventListener('resize', () => app.changed(true));
