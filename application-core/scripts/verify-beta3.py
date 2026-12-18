"""Prüfung der beiden Beta.3-Archive. Aufruf mit Paketordner, Vergleichsbuild, leerem Ziel und optionalen Paaren Altbuild + synthetischer Bestandsordner."""
from pathlib import Path, PurePosixPath
from hashlib import sha256
from zipfile import ZipFile
from html.parser import HTMLParser
import os, re, shutil, sys
if not __debug__:
    raise RuntimeError('Python ohne Optimierung starten')
packages, build, work = map(Path,sys.argv[1:4])
work.mkdir(parents=True,exist_ok=False)
base='EWD-Dashboard-0.6.0-beta.3'
roles=['01_ADMIN','02_IMPORT','03_DATA','04_RELEASE','05_UPDATE','06_ARCHIV','07_BACKUP','08_DOKUMENTATION']
programs={'START_HIER.html','01_ADMIN/Admin.html','01_ADMIN/P2-Admin.html','04_RELEASE/Dashboard.html','04_RELEASE/P2-Dashboard.html'}
guides={'0410_BETRIEBSPRUEFUNG.html','047_ANWENDERPRUEFUNG.html','048_ANWENDERPRUEFUNG.html','049_ANWENDERPRUEFUNG.html','P410_PERFORMANCE_DIAGNOSE.html','P410_WIEDERANLAUF.html','P4_PRUEFUNG.html','UPDATE.html','EXPORTVERTRAG.md','P5A_LW_ABNAHME.md','P5A_KPI_PRUEFUNG.md','P5A_LW003_JAHRESLAUF.md','P5A_BETA3.md','P5A_PLAETZE.md','P5A_W009.png','P5A_GEO.png','P5A_PROZESSMONITOR.png','PRUEFBERICHT.txt','LIZENZEN/echarts-LICENSE.txt','LIZENZEN/echarts-NOTICE.txt','LIZENZEN/zrender-LICENSE.txt','LIZENZEN/tslib-LICENSE.txt.txt'}
allowed=programs|{'UPDATE.html'}|{'08_DOKUMENTATION/'+n for n in guides}
markers={r+'/ewd-p2-ordner.json' for r in ['03_DATA','04_RELEASE']}
def digest(data):
    return sha256(data).hexdigest()
def snapshot(path):
    return {f.relative_to(path).as_posix():digest(f.read_bytes()) for f in path.rglob('*') if f.is_file()}
def inspect(update):
    name=base+('-Update' if update else '')+'.zip'
    path=packages/name
    checksum=digest(path.read_bytes())
    assert (packages/(name+'.sha256')).read_text().strip()==checksum+'  '+name
    with ZipFile(path) as z:
        names=z.namelist()
        assert len(names)==len(set(n.casefold() for n in names))
        for f in z.infolist():
            assert not f.flag_bits&1 and f.file_size<16*1024*1024
            assert (f.external_attr>>16)&0o170000 in (0o040000,0o100000)
            assert not PurePosixPath(f.filename).is_absolute() and '..' not in PurePosixPath(f.filename).parts
        assert z.testzip() is None
        dirs={n for n in names if n.endswith('/')}
        assert dirs==(set() if update else {r+'/' for r in roles})
        files=set(names)-dirs-{'SHA256SUMS.txt'}
        assert files==allowed|(set() if update else markers),files.symmetric_difference(allowed)
        lines=z.read('SHA256SUMS.txt').decode().splitlines()
        assert len(lines)==len(files)
        hashes={line[66:]:line[:64] for line in lines}
        assert hashes=={n:digest(z.read(n)) for n in files}
        for n in files:
            if n.endswith('.html'):
                ref=build/('08_DOKUMENTATION/UPDATE.html' if n=='UPDATE.html' else n)
                assert hashes[n]==digest(ref.read_bytes()),n
                assert b'{{VERSION}}' not in z.read(n)
        assert not any(n.lower().endswith(('.csv','.sql','.log','.exe','.cjs')) for n in files)
        for n in ('START_HIER.html','01_ADMIN/Admin.html','04_RELEASE/Dashboard.html','UPDATE.html'):
            assert b'0.6.0-beta.3' in z.read(n)
        assert os.environ['EWD_DELIVERY_SHA'].encode() in z.read('08_DOKUMENTATION/PRUEFBERICHT.txt')
        dest=work/('Update' if update else 'Neu')
        assert not dest.exists()
        z.extractall(dest)
        print(name, path.stat().st_size, checksum, len(files),'Einzelhashes, CRC, Pfade, Dateiliste und Build identisch')
        return dest,hashes
fresh,full=inspect(False)
patch,changes=inspect(True)
assert all(full[n]==h for n,h in changes.items())
assert set(full)-set(changes)==markers
for n in sorted(programs):
    print(n,full[n])
class Links(HTMLParser):
    def handle_starttag(self,tag,attrs):
        if tag!='a':return
        href=dict(attrs).get('href','').split('#')[0]
        if href:
            assert (fresh/href).is_file(),href
Links().feed((fresh/'START_HIER.html').read_text())
assert len(sys.argv[4:])%2==0
for i in range(4,len(sys.argv),2):
    previous,seed=map(Path,sys.argv[i:i+2])
    old=work/('Alt'+str(i))
    shutil.copytree(seed,old)
    for r in roles:(old/r).mkdir(exist_ok=True)
    for n in programs:
        shutil.copyfile(previous/n,old/n)
    shutil.copytree(previous/'08_DOKUMENTATION',old/'08_DOKUMENTATION',dirs_exist_ok=True)
    for n in ['02_IMPORT/Original.txt','05_UPDATE/Hinweis.txt','08_DOKUMENTATION/Eigene_Notiz.txt','04_RELEASE/Bestand.txt']:
        with (old/n).open('x') as out:out.write('Lokale Prüfmarke')
    protected=snapshot(old)
    assert any('ka-ref001-' in key for key in protected)
    assert any('ka-week-policy-' in key for key in protected)
    assert any(key.startswith('06_ARCHIV/') for key in protected)
    assert any(key.startswith('07_BACKUP/') for key in protected)
    if i==6:
        assert sum(bool(re.fullmatch(r'03_DATA/ka-lw-base-[0-9a-f]{32}.json',key)) for key in protected)==5
    new=work/('Aktualisiert'+str(i))
    shutil.copytree(old,new)
    shutil.copytree(patch,new,dirs_exist_ok=True)
    after=snapshot(new)
    keep={n:h for n,h in protected.items() if n not in changes}
    assert all(after.get(n)==h for n,h in keep.items())
    assert all(after.get(n)==h for n,h in changes.items())
    assert snapshot(old)==protected
    rollback=work/('Rueckfall'+str(i))
    shutil.copytree(old,rollback)
    assert snapshot(rollback)==protected
    print(seed.name,len(keep),'Dateien bytegleich. Vollständige Rückfallkopie geprüft.')
