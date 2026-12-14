"""Static report on fernweh.html. Run from anywhere:  python tools/audit.py
tools/check.py turns the same findings into pass or fail; this script only prints them.

Lists names defined but never used, click actions without a handler (and handlers without a button),
CSS classes that no markup uses, English strings that still hold Chinese, and Chinese text outside tr()."""
import io,re,sys,os
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
CJK=re.compile(r'[一-鿿]')

def parts(s):
    css=''.join(m.group(1) for m in re.finditer(r'<style[^>]*>(.*?)</style>',s,re.S))
    js=max((m.group(1) for m in re.finditer(r'<script(?![^>]*src)[^>]*>(.*?)</script>',s,re.S)),key=len)
    html=re.sub(r'<style.*?</style>|<script.*?</script>','',s,flags=re.S)
    return css,js,html

def analyze(s):
    css,js,html=parts(s); r={'sizes':(len(css),len(js),len(html))}
    # 1. functions and top-level consts that are never used
    names=set(re.findall(r'\bfunction (\w+)\(',js))
    names|=set(re.findall(r'(?:^|[;\n,{}])\s*(?:const|let)\s+(\w+)=',js))
    names|=set(re.findall(r',(\w+)=(?:\([^()]*\)|\w+)=>',js))
    r['unused']=[n for n in sorted(names) if len(re.findall(r'(?<![\w$])(?<![\w$]\.)'+re.escape(n)+r'(?![\w$])',js))<=1]
    # 2. click actions: data-a values in markup vs case labels (also when the attribute name is chosen at run time)
    acts=set(re.findall(r'data-a="([a-z0-9]+)"',js+html))|set(re.findall(r"'data-a'\}=\"([a-z0-9]+)\"",js))
    i=js.index("el.onclick="); blk=js[i:js.index("el.onchange=",i)]
    cases=set(re.findall(r"case'(\w+)'",blk))|set(re.findall(r"\ba==='(\w+)'",blk))
    j=js.find("{const oc=el.onclick;el.onclick=")
    if j>=0: cases|=set(re.findall(r"\ba==='(\w+)'",js[j:js.index("oc(e)",j)]))
    r['nocase']=sorted(acts-cases); r['nomarkup']=sorted(cases-acts)
    # 3. CSS: class and id selectors that never appear in js/html
    used=js+html
    cls=set(re.findall(r'\.([a-zA-Z][\w-]*)',re.sub(r'url\([^)]*\)|\d*\.?\d+(px|s|em|%)\b|\d\.\d','',css)))
    ids=set(re.findall(r'#([a-zA-Z][\w-]*)',re.sub(r'#[0-9a-fA-F]{3,8}\b','',css)))
    r['deadcss']=[c for c in sorted(cls|ids) if not re.search(r'(?<![\w-])'+re.escape(c)+r'(?![\w-])',used)]
    # 4. copy: tr() pairs, middots, Chinese outside tr()
    pairs=list(re.finditer(r"tr\((['`])((?:(?!\1)[^\\]|\\.)*)\1,(['`])((?:(?!\3)[^\\]|\\.)*)\3\)",js))
    r['tr_cjk_en']=[m.group(0)[:90] for m in pairs if CJK.search(m.group(4))]
    r['tr_middot']=[m.group(0)[:90] for m in pairs if re.search(r'(?<!·)·(?!·)|•',m.group(2)+m.group(4))]
    lits=[]
    for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`|\"((?:[^\"\\\n]|\\.)*)\"",js):
        t=m.group(1) or m.group(2) or m.group(3) or ''
        if not CJK.search(t) or js[max(0,m.start()-4):m.start()].endswith('tr('): continue
        if m.group(2) is not None:
            t=re.sub(r"tr\(`(?:[^`\\]|\\.)*`,`(?:[^`\\]|\\.)*`\)|tr\('(?:[^'\\]|\\.)*','(?:[^'\\]|\\.)*'\)",'',t)
            if not CJK.search(t): continue
        line=js.rfind('\n',0,m.start())+1
        lits.append((m.start(),t,js[line:line+10]))
    r['cjk_lits']=lits
    r['misc']={p:len(re.findall(p,js)) for p in [r'console\.\w+\(',r'\bdebugger\b',r'TODO|FIXME|XXX',r'alert\(',r'confirm\(',r'innerHTML\s*=',r'localStorage\.\w+\(',r'setInterval\(',r'eval\(|new Function']}
    return r

if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    r=analyze(io.open(os.path.join(ROOT,'fernweh.html'),encoding='utf-8').read())
    print('sizes: css %d js %d html %d'%r['sizes'])
    print('\nNAMES USED ONCE (defined, never referenced):',len(r['unused'])); print(' '.join(r['unused']))
    print('\nACTIONS with no case:',r['nocase']); print('CASES with no markup:',r['nomarkup'])
    print('\nCSS classes and ids not in js/html:',len(r['deadcss'])); print(' '.join(r['deadcss']))
    print('\ntr() with CJK in the English side:',len(r['tr_cjk_en'])); print('\n'.join(r['tr_cjk_en'][:20]))
    print('\ntr() with a middot:',len(r['tr_middot'])); print('\n'.join(r['tr_middot'][:20]))
    print('\nCJK string literals outside tr():',len(r['cjk_lits']))
    for a,t,_ in r['cjk_lits'][:120]: print(a,t[:70].replace('\n',' '))
    print()
    for k,v in r['misc'].items(): print(k,v)
