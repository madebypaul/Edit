import re,json
P='vendor/node_modules/@tabler/icons/icons/outline/'
o={}
for n in 'wand adjustments crop scissors eraser typography photo-plus pencil blur frame stack-2 arrow-back-up arrow-forward-up download copy share trash eye eye-off chevron-up chevron-down rotate-2 rotate-clockwise-2 flip-vertical plus photo'.split():
    s=open(P+n+'.svg').read(); s=re.sub(r'<!--.*?-->','',s,flags=re.S); b=re.search(r'<svg[^>]*>(.*)</svg>',s,re.S).group(1)
    b=re.sub(r'<path stroke="none"[^>]*/>','',b); b=re.sub(r'\s+',' ',b).strip()
    o[n]='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+b.replace('> <','><')+'</svg>'
open('public/js/icons.js','w').write('// Tabler Icons, MIT licence. See /licences.txt\nexport const ICONS = '+json.dumps(o,indent=1)+';\n')
