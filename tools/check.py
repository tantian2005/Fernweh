"""Pass-or-fail checks for this repository. Run before handing over any change:  python tools/check.py
Exit code 0 means every check passed. CI runs it on every push and pull request (.github/workflows/check.yml).

Each check stands for a rule that used to be written out for agents (the old HANDOVER.md). The reasons are in the messages.
Known exceptions live in tools/check-baseline.json; add to it only when a new case is deliberate."""
import gzip,io,json,os,re,subprocess,sys,tempfile
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import audit
ROOT=os.path.normpath(audit.ROOT); P=lambda *a:os.path.join(ROOT,*a)
sys.stdout.reconfigure(encoding='utf-8')
s=io.open(P('fernweh.html'),encoding='utf-8').read()
B=json.load(io.open(P('tools','check-baseline.json'),encoding='utf-8'))
css,js,html=audit.parts(s); r=audit.analyze(s); fails=[]
def check(ok,msg,items=()):
    if not ok: fails.append(msg+(':\n    '+'\n    '.join(str(x)[:160] for x in list(items)[:12]) if items else ''))

# syntax: every inline script must parse
for n,m in enumerate(re.finditer(r'<script(?![^>]*src)[^>]*>(.*?)</script>',s,re.S)):
    with tempfile.NamedTemporaryFile('w',suffix='.js',delete=False,encoding='utf-8') as f: f.write(m.group(1))
    p=subprocess.run(['node','--check',f.name],capture_output=True,text=True); os.unlink(f.name)
    check(p.returncode==0,'script block %d in fernweh.html does not parse'%n,[p.stderr.strip()])
for f in ['sw.js','tools/release.js','tools/smoke.js','tools/smoke-run.js']:
    p=subprocess.run(['node','--check',P(f)],capture_output=True,text=True)
    check(p.returncode==0,f+' does not parse',[p.stderr.strip()])

# dead code and click wiring
check(not r['unused'],'names defined but never used (delete them)',r['unused'])
check(not r['nocase'],'data-a actions with no case in el.onclick',r['nocase'])
check(not r['nomarkup'],'el.onclick cases that no markup uses',r['nomarkup'])
check(not r['deadcss'],'CSS classes or ids that no markup uses',r['deadcss'])

# copy: the English interface must be all English; every new Chinese string goes through tr('中文','English'); no middots
check(not r['tr_cjk_en'],"tr() whose English side has Chinese",r['tr_cjk_en'])
check(not r['tr_middot'],'tr() text with a middot (the interface uses none)',r['tr_middot'])
known=set(B['cjk_outside_tr'])
new=[t for _,t,head in r['cjk_lits'] if not head.startswith('const CHG=') and t not in known]
check(not new,"Chinese text outside tr(): write it as tr('中文','English')",new)

# type scale: CSS font sizes are 12, 14, 17 or 24 px
sizes=re.findall(r'font(?:-size)?:\s*(?:[\w-]+\s+)*?(\d+(?:\.\d+)?)px',css+html+' '.join(re.findall(r'style="[^"]*"',js)))
check(set(sizes)<=set(B['font_px']),'font sizes outside 12/14/17/24 px',sorted(set(sizes)-set(B['font_px'])))

# accent colour: use --acr/--acb/... in CSS and ACR/ACB/... in scripts, not the orange itself
o=len(re.findall(r'#f5a623|245,\s*166,\s*35',s,re.I))
check(o<=B['orange_literals'],'orange written out %d times (allowed %d): use the accent variables'%(o,B['orange_literals']))

# settings: every S.set key has a default in DEF; every DEF key is exported (SKEYS) unless listed as not exported
DEF=set(re.findall(r'(\w+):',re.search(r'const DEF=\{(.*?)\};',js).group(1)))
SK=set(re.search(r'SKEYS=\[([^\]]*)\]',js).group(1).replace("'",'').split(','))
used=set(re.findall(r'S\.set\.(\w+)',js))|set(re.findall(r"setv\('(\w+)'",js))
check(used<=DEF|set(B['set_keys_without_default']),'settings with no default in DEF (norm() would drop or keep bad values)',sorted(used-DEF-set(B['set_keys_without_default'])))
check(DEF-SK<=set(B['set_keys_not_exported']),'settings in DEF but not in SKEYS, so backups lose them',sorted(DEF-SK-set(B['set_keys_not_exported'])))

# release bookkeeping that tools/release.js writes
av=re.search(r"const APPV='([^']*)',APPD='([^']*)'",js)
check(av and re.fullmatch(r'\d+\.\d+\.\d+',av.group(1)),'APPV must look like 1.0.1')
CHG=json.loads(re.search(r'const CHG=(\[.*\]);\n',js).group(1))
check(all(len(x)==4 and not re.search(r'(?<!·)·(?!·)',x[2]+x[3]) and not audit.CJK.search(x[3]) for x in CHG),'CHG entries are ["version","date","中文","English"], English without Chinese, no middots')
check(CHG[0][0] in ('',av.group(1)),'the top CHG entry is the current version or the next, unreleased one (empty version)')
cache=re.search(r"const CACHE = 'fernweh-v(\d+)'",io.open(P('sw.js'),encoding='utf-8').read())
check(cache,'CACHE not found in sw.js')

# sizes (ROADMAP stage 8): program and core data, gzip
for f,lim in B['gzip_kb'].items():
    kb=len(gzip.compress(open(P(f),'rb').read(),9))/1024
    check(kb<=lim,'%s is %.0f KB gzip, over the %d KB budget'%(f,kb,lim))

# privacy: no personal email addresses in files changed since CHECK_BASE (python tools/check.py --all: every tracked file)
base=os.environ.get('CHECK_BASE') or 'HEAD'
git=lambda *a: subprocess.run(['git',*a],cwd=ROOT,capture_output=True,text=True).stdout.split()
files=git('ls-files') if '--all' in sys.argv else git('diff','--name-only',base)+git('ls-files','--others','--exclude-standard')
mails=[]
for f in files:
    if f.startswith('data/') or not re.search(r'\.(md|html|js|py|json|txt|webmanifest|yml)$',f): continue
    if not os.path.isfile(P(f)): continue
    for m in re.findall(r'[\w.+-]+@[\w-]+\.[\w.]+',io.open(P(f),encoding='utf-8',errors='ignore').read()):
        if not re.search(r'noreply|example\.|@users\.noreply',m) and m not in B['emails_allowed']: mails.append(f+': '+m)
check(not mails,'email addresses in tracked files (the user\'s email stays private)',mails)

# ROADMAP.md records every change to the program
# (a release alone, which only moves version numbers, the changelog and ?v=, does not count as a change)
def bare(t): return re.sub(r"const APPV='[^']*',APPD='[^']*'|const CHG=.*|\?v=\d+|fernweh-v\d+",'',t)
def program_changed(base):
    for f in ['fernweh.html','sw.js']:
        p=subprocess.run(['git','show',base+':'+f],cwd=ROOT,capture_output=True)
        if p.returncode: return False
        if bare(p.stdout.decode('utf-8'))!=bare(io.open(P(f),encoding='utf-8',newline='').read()): return True
    return False
d=subprocess.run(['git','diff','--name-only',base,'--','ROADMAP.md'],cwd=ROOT,capture_output=True,text=True)
if d.returncode==0 and program_changed(base):
    check(d.stdout.strip()=='ROADMAP.md','fernweh.html or sw.js changed since %s but ROADMAP.md did not: record the change there'%base)

if fails:
    print('FAILED %d check(s):'%len(fails)); [print('- '+f) for f in fails]; sys.exit(1)
print('all checks passed')
