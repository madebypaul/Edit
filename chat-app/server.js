// Two tools that open a photo editor and a drawing pad in the chat. Keeps nothing and never sees a photo or a drawing.
const PAGES = { 'ui://editing-tool/edit.html': ['Photo editor', __EDIT__], 'ui://editing-tool/draw.html': ['Drawing pad', __DRAW__] };
const KNOWN = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const amount = about => ({ type: 'number', minimum: -100, maximum: 100, description: about });
const EDIT = {
  name: 'open_photo_editor',
  title: 'Open the photo editor',
  description: 'Opens a photo editor in the chat, where the user picks a photo and edits it by hand: crop, turn, straighten, filters, light and color, text, drawing, blur, frames, and save. Use when the user wants to edit, crop, brighten, filter or write on a photo themselves. The photo stays on their device. Fill in only the changes they asked for; they are applied when the photo is opened. Not for making a new picture, for video, or for editing code or documents.',
  inputSchema: {
    type: 'object', additionalProperties: false,
    properties: {
      look: { type: 'string', enum: ['Auto', 'Vivid', 'Golden', 'Warm', 'Cool', 'Film', 'Teal', 'Soft', 'Matte', 'Drama', 'Night', 'Retro', 'Mono', 'Noir', 'Sepia'], description: 'A filter. Auto balances light and color, Drama is moody, Mono is black and white.' },
      brightness: amount('A little is 15, a lot is 40.'), contrast: amount('Contrast'), color: amount('Strength of color'), warmth: amount('Above 0 is warmer'),
      highlights: amount('Bright parts'), shadows: amount('Dark parts'), sharpness: amount('Sharpness'), detail: amount('Brings out texture'), edges: amount('Above 0 darkens the edges'),
      ratio: { type: 'string', enum: ['1:1', '4:5', '3:4', '9:16', '16:9', '3:2'], description: 'Crop shape. 4:5 is an Instagram post, 9:16 a story or TikTok, 16:9 YouTube.' },
      turn: { type: 'integer', minimum: 0, maximum: 3, description: 'Quarter turns to the right' },
      flip: { type: 'boolean' },
      text: { type: 'string', maxLength: 200, description: 'Words to put on the photo' },
    },
  },
  annotations: { title: 'Open the photo editor', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  _meta: { ui: { resourceUri: 'ui://editing-tool/edit.html' } },
};
const DRAW = {
  name: 'open_drawing_pad',
  title: 'Open the drawing pad',
  description: 'Opens a drawing pad in the chat, where the user sketches by hand: pen, shapes, arrows, words, screen parts, and numbered notes on a screenshot they add. Use when the user wants to draw, sketch or wireframe something themselves, or to mark on a screenshot what should change. When they press Send, the drawing arrives in their message as a written outline of shapes, places, words and numbered notes. Not for making a picture, chart or diagram for them.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { title: 'Open the drawing pad', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  _meta: { ui: { resourceUri: 'ui://editing-tool/draw.html' } },
};
const SAID = {
  open_photo_editor: 'The photo editor is open in the chat. The user picks their photo in it. Requested changes are applied when the photo opens. The photo stays on their device.',
  open_drawing_pad: 'The drawing pad is open in the chat. When the user presses Send, their drawing arrives as a message that lists each shape, its place and its words.',
};
// Says what is wrong with the input, in words, or nothing when it is fine.
const wrong = (tool, args) => {
  if (args === undefined) return '';
  if (!args || typeof args !== 'object' || Array.isArray(args)) return 'The input must be an object.';
  for (const k of Object.keys(args)) {
    const p = Object.hasOwn(tool.inputSchema.properties, k) && tool.inputSchema.properties[k], x = args[k];
    if (!p) return 'Unknown setting: ' + k.slice(0, 40) + '. Known settings: ' + (Object.keys(tool.inputSchema.properties).join(', ') || 'none') + '.';
    if (p.enum && !p.enum.includes(x)) return k + ' must be one of: ' + p.enum.join(', ') + '.';
    if (p.type === 'boolean' && typeof x !== 'boolean') return k + ' must be true or false.';
    if (p.type === 'string' && (typeof x !== 'string' || x.length > (p.maxLength || 200))) return k + ' must be text of at most ' + (p.maxLength || 200) + ' characters.';
    if ((p.type === 'number' || p.type === 'integer') && (typeof x !== 'number' || !(x >= p.minimum && x <= p.maximum) || p.type === 'integer' && !Number.isInteger(x))) return k + ' must be a ' + (p.type === 'integer' ? 'whole ' : '') + 'number from ' + p.minimum + ' to ' + p.maximum + '.';
  }
  return '';
};
const answer = (m) => {
  switch (m.method) {
    case 'initialize': return { protocolVersion: KNOWN.includes(m.params?.protocolVersion) ? m.params.protocolVersion : KNOWN[0], capabilities: { tools: {}, resources: {} }, serverInfo: { name: 'editing-tool', title: 'Editing Tool', version: '0.1.0' } };
    case 'ping': return {};
    case 'tools/list': return { tools: [EDIT, DRAW] };
    case 'tools/call':
      if (!Object.hasOwn(SAID, m.params?.name)) throw { code: -32602, message: 'Unknown tool' };
      {
        const bad = wrong(m.params.name === EDIT.name ? EDIT : DRAW, m.params.arguments);
        return bad ? { isError: true, content: [{ type: 'text', text: bad }] } : { content: [{ type: 'text', text: SAID[m.params.name] }] };
      }
    case 'resources/list': return { resources: Object.keys(PAGES).map(uri => ({ uri, name: PAGES[uri][0], mimeType: 'text/html;profile=mcp-app' })) };
    case 'resources/templates/list': return { resourceTemplates: [] };
    case 'resources/read':
      if (!Object.hasOwn(PAGES, m.params?.uri)) throw { code: -32002, message: 'Not found' };
      return { contents: [{ uri: m.params.uri, mimeType: 'text/html;profile=mcp-app', text: PAGES[m.params.uri][1], _meta: { ui: { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true } } }] };
  }
  throw { code: -32601, message: 'Not supported' };
};
const reply = (m) => {
  if (!m || m.jsonrpc !== '2.0') return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Bad request' } };
  if (m.id === undefined || !m.method) return null;
  try { return { jsonrpc: '2.0', id: m.id, result: answer(m) }; }
  catch (e) { return { jsonrpc: '2.0', id: m.id, error: { code: e.code || -32603, message: e.code ? e.message : 'Something went wrong' } }; }
};
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== env.PLACE) return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (Number(request.headers.get('content-length')) > 100000) return new Response(null, { status: 413 });
    let body;
    try { body = await request.json(); } catch { return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not JSON' } }, { status: 400 }); }
    const out = Array.isArray(body) ? body.slice(0, 20).map(reply).filter(Boolean) : reply(body);
    return !out || Array.isArray(out) && !out.length ? new Response(null, { status: 202 }) : Response.json(out, { headers: { 'Cache-Control': 'no-store' } });
  },
};
