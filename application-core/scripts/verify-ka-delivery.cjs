'use strict';
// Engineering-only verification; users open START_HIER.html without these tools.
const {execFileSync}=require('node:child_process'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),version=require('../package.json').version;
const code=String.raw`
import hashlib,json,sys,zipfile
from pathlib import Path
root=Path(sys.argv[1]);version=sys.argv[2];tested=Path(sys.argv[3])if sys.argv[3] else None;package_version=version+sys.argv[4]
programs=['08_DOKUMENTATION/050_ANWENDERANLEITUNG.html','START_HIER.html','01_ADMIN/Admin.html','01_ADMIN/P2-Admin.html','04_RELEASE/Dashboard.html','04_RELEASE/P2-Dashboard.html','08_DOKUMENTATION/047_ANWENDERPRUEFUNG.html','08_DOKUMENTATION/048_ANWENDERPRUEFUNG.html','08_DOKUMENTATION/049_ANWENDERPRUEFUNG.html','08_DOKUMENTATION/0410_BETRIEBSPRUEFUNG.html','08_DOKUMENTATION/UPDATE.html','08_DOKUMENTATION/P410_PERFORMANCE_DIAGNOSE.html','08_DOKUMENTATION/P410_WIEDERANLAUF.html','08_DOKUMENTATION/P4_PRUEFUNG.html']
if version in ('0.5.1','0.5.2','0.5.3'):programs.append('08_DOKUMENTATION/051_ANWENDERANLEITUNG.html')
if version in ('0.5.2','0.5.3'):programs.append('08_DOKUMENTATION/052_ANWENDERANLEITUNG.html')
results=[]
for suffix in ['', '-Update']:
 p=root/'application-core/dist/ka'/('EWD-Dashboard-'+package_version+suffix+'.zip');sha=hashlib.sha256(p.read_bytes()).hexdigest()
 assert p.with_suffix('.zip.sha256').read_text().split()[0]==sha,'External checksum'
 with zipfile.ZipFile(p)as z:
  assert z.testzip()is None
  assert len(z.namelist())==len(set(z.namelist()))
  for n in z.namelist():
   assert not n.startswith('/')and '..'not in n.split('/')and '\\'not in n and ':'not in n,n
   assert (z.getinfo(n).external_attr>>16)&0o170000!=0o120000,'Symlink '+n
  members=[]
  for line in z.read('SHA256SUMS.txt').decode().splitlines():
   h,n=line.split('  ',1);assert hashlib.sha256(z.read(n)).hexdigest()==h,n;members.append(n)
  assert set(members)==set(n for n in z.namelist()if not n.endswith('/')and n!='SHA256SUMS.txt')
  if tested:
   for n in programs:assert z.read(n)==(tested/n).read_bytes(),'Programme abweichend: '+n
  if suffix:
   assert not any(n.split('/')[0]in ['02_IMPORT','03_DATA','06_ARCHIV','07_BACKUP']for n in z.namelist())
   assert z.read('UPDATE.html')==z.read('08_DOKUMENTATION/UPDATE.html')
   if version in ('0.5.2','0.5.3'):
    update_members=set(programs+['UPDATE.html','08_DOKUMENTATION/EXPORTVERTRAG.md','SHA256SUMS.txt'])
    assert set(z.namelist())==update_members,'Unexpected update member'
  else:
   for n in ['01_ADMIN','02_IMPORT','03_DATA','04_RELEASE','05_UPDATE','06_ARCHIV','07_BACKUP','08_DOKUMENTATION']:assert n+'/'in z.namelist()
   required=['P410_PRUEFBERICHT.md','P410_ANFORDERUNGSMATRIX.md','P410_ENTWICKLUNG.md','P410_TESTPROTOKOLL.txt','P410_FEHLERKATALOG.json','P410_WIDGET_DEFINITIONEN.json','P410_GERENDERTE_DEFINITIONEN.json','P410_VERGLEICHSDEFINITIONEN.md','P410_IMPORT_PERFORMANCE.synthetic.json','P410_PERFORMANCE_DIAGNOSE.html','P410_WIEDERANLAUF.html','EXPORTVERTRAG.md','KA_FACHKONZEPT.md']
   for n in required:assert '08_DOKUMENTATION/'+n in z.namelist(),n
   if version not in ('0.5.1','0.5.2','0.5.3'):
    images=list((root/'docs/P410_SCREENSHOTS').glob('*.png'));assert len(images)>=51
    for pimage in images:assert z.read('08_DOKUMENTATION/P410_SCREENSHOTS/'+pimage.name)==pimage.read_bytes()
   if version=='0.5.0':
    for required in ['P5A_FACHKONZEPT.md','P5A_ANFORDERUNGSMATRIX.md','P5A_ANFORDERUNGSMATRIX.json','P5A_PRUEFBERICHT.md','P5A_DATENANFORDERUNGEN.md','P5A_KPI_WIDGET_KATALOG.json','P5A_QUELLEN_FELDKATALOG.json','P5A_REPORT-001.json','P5A_THEMENSPEICHER.json','P5A_DATENSCHUTZ_INTEGRITAET.md','P5A_WIEDERHERSTELLUNG.md','P5A_PERFORMANCEBERICHT.md','P5A_GERENDERTE_REGISTRY.json']:
     assert '08_DOKUMENTATION/'+required in z.namelist(),required
    pictures=list((root/'docs/P5A_SCREENSHOTS').glob('*.jpg'));assert len(pictures)>=96
    for picture in pictures:assert z.read('08_DOKUMENTATION/P5A_SCREENSHOTS/'+picture.name)==picture.read_bytes()
    assert len([n for n in z.namelist()if n.startswith('08_DOKUMENTATION/Testdaten/Lieferantenwechsel/')and n.endswith('.csv')])==15
   if version in ('0.5.1','0.5.2','0.5.3'):
    for required in ['P5A_051_AUFTRAG.md','P5A_051_ANFORDERUNGSMATRIX.md','P5A_051_PRUEFBERICHT.md','P5A_051_KPI_WIDGET_KATALOG.json','P5A_051_KPI_ABDECKUNG.md','P5A_051_QUELLEN_FELDKATALOG.json','P5A_051_STATUSVERTRAG.md','P5A_051_DATENSCHUTZ_INTEGRITAET.md','P5A_051_WIEDERHERSTELLUNG.md','P5A_051_PERFORMANCE.json','P5A_051_DATENSTATUS.md','P5A_051_REPORT-001.json']:
     assert '08_DOKUMENTATION/'+required in z.namelist(),required
    pictures=list((root/'docs/P5A_051_SCREENSHOTS').glob('*.jpg'));assert len(pictures)>=96
    for picture in pictures:assert z.read('08_DOKUMENTATION/P5A_051_SCREENSHOTS/'+picture.name)==picture.read_bytes()
    assert len([n for n in z.namelist()if n.startswith('08_DOKUMENTATION/Testdaten/Lieferantenwechsel-051/')and n.endswith('.csv')])==16
    catalog=json.loads(z.read('08_DOKUMENTATION/P5A_051_KPI_WIDGET_KATALOG.json'));assert len(catalog['definitions'])==78
    assert all(x['proof']['actual']==x['proof']['expected']for x in catalog['definitions'])
    assert '08_DOKUMENTATION/LIZENZEN/noble-hashes-LICENSE.txt'in z.namelist()
   if version in ('0.5.2','0.5.3'):
    reports=['P5A_052_PRUEFSTAND.md','P5A_052_REDTEAM.md','P5A_052_PERFORMANCE.md','P5A_052_DATENSCHUTZ_INTEGRITAET.md','P5A_052_ABNAHME_LOKAL.md','P5A_052_BROWSER_GROSSIMPORT.json']
    verification=json.loads(z.read('Verification.json'));assert verification['version']==version and verification.get('packageVersion',version)==package_version
    for name in programs:assert hashlib.sha256(z.read(name)).hexdigest()==verification['programHashes'][name]
    for picture in (root/'docs/P5A_052_SCREENSHOTS').glob('*.jpg'):assert z.read('08_DOKUMENTATION/P5A_052_SCREENSHOTS/'+picture.name)==picture.read_bytes()
    catalog052=json.loads(z.read('08_DOKUMENTATION/P5A_052_KPI_WIDGET_KATALOG.json'));assert len(catalog052['definitions'])==78
    assert catalog052['publicPolicy']=='lw-fixed-kpi-1'
    for report in reports:
     assert z.read('08_DOKUMENTATION/'+report)==(root/'docs'/report).read_bytes(),report
   for directory in ['src','scripts','templates','test','fixtures']:
    for source in (root/'application-core'/directory).rglob('*'):
     if source.is_file()and source.suffix in ['.ts','.mjs','.cjs','.js','.css','.html','.json','.csv']:
      name='QUELLCODE/'+source.relative_to(root).as_posix();assert z.read(name)==source.read_bytes(),name
  results.append({'file':p.name,'sha256':sha,'bytes':p.stat().st_size,'members':len(z.namelist()),'checksummed':len(members),'testedProgramsUnchanged':True if tested else None,'sourceMatches':True if not suffix else None})
print(json.dumps(results,indent=2))
`;
process.stdout.write(execFileSync('python3',['-c',code,root,version,process.env.EWD_PACKAGE_TESTED_DIR??'',process.env.EWD_PACKAGE_SUFFIX??''],{encoding:'utf8'}));
