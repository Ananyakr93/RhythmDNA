"""Build one self-contained HTML shell from named ES-module dependencies."""
import base64,re
from pathlib import Path
IMPORT=re.compile(r"^import\s+\{([^}]+)\}\s+from\s+'\./([a-zA-Z0-9_-]+)\.mjs';[ \t]*$",re.M)
EXPORT=re.compile(r'^export\s+(?:async\s+)?(?:const|let|class|function)\s+(\w+)',re.M)
def symbol(name):return '__'+name.replace('-','_')
def shell(root:Path)->bytes:
    template=(root/'index.html').read_text(encoding='utf-8-sig')
    src=root/'src';bundles=[];seen=set();visiting=set()
    def convert(source):
        def rewrite(m):
            name=m[2]
            visit(name)
            return f'const {{{m[1]}}}={symbol(name)};'
        return IMPORT.sub(rewrite,source)
    def visit(name):
        if name in seen:return
        if name in visiting:raise ValueError(f'Circular dependency: {name}')
        visiting.add(name)
        source=convert((src/f'{name}.mjs').read_text(encoding='utf-8-sig'))
        if re.search(r'^import\s',source,re.M):raise ValueError(f'Unsupported import in {name}')
        names=EXPORT.findall(source)
        if not names or len(names)!=len(re.findall(r'^export\s',source,re.M)):raise ValueError(f'Unsupported export in {name}')
        source=re.sub(r'^export\s+','',source,flags=re.M)
        bundles.append(f'const {symbol(name)}=(()=>{{\n{source}\nreturn {{{",".join(names)}}};\n}})();')
        seen.add(name);visiting.remove(name)
    source=convert((src/'app.mjs').read_text(encoding='utf-8-sig'))
    if re.search(r'^import\s|^export\s',source,re.M):raise ValueError('Unsupported application import/export')
    bundles.append(source)
    js='\n'.join(bundles)
    if '</script' in js.lower():raise ValueError('Unsafe HTML script boundary')
    css=(root/'style.css').read_text(encoding='utf-8-sig')
    if '</style' in css.lower():raise ValueError('Unsafe HTML style boundary')
    page=template.replace('<link rel="stylesheet" href="./style.css">',f'<style>{css}</style>')
    icon=base64.b64encode((root/'icon.svg').read_bytes()).decode('ascii')
    page=page.replace('href="./icon.svg"',f'href="data:image/svg+xml;base64,{icon}"')
    page,n=re.subn(r'<script type="module" src="\./src/app\.mjs"[^>]*></script>',lambda _:f'<script type="module">\n{js}\n</script>',page)
    if n!=1:raise ValueError('Missing script placeholder')
    return page.encode('utf-8')

