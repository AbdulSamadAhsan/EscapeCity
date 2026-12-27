#!/usr/bin/env bash
set -euo pipefail

# Build a fresh, isolated Android test package from the existing native shell
# and the deployed 2.4.24 browser game. The older APK and native DEX are kept.
ROOT="$(pwd)"
BUILD="$(mktemp -d)"
cd "$BUILD"
curl -fsSL --retry 4 --max-time 120 \
  'https://escape-city-drift.vercel.app/downloads/Escape-City-Drift-2.4.24-20432-Test-Original.apk' \
  -o original.apk
echo '914e551a5501fcbe052ce2bada1185f6b03a8d7d669c2937f17aff0b2532bb18  original.apk' | sha256sum -c -
apktool d -f -s original.apk -o decoded

python3 - <<'PY'
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import urllib.request
NAMES=["Barlow-LICENSE.txt","Chakra-LICENSE.txt","adventure-loader.js","adventure-payload-1.txt","adventure-payload-2.txt","adventure-payload-3.txt","adventure-payload-4.txt","adventure-responsive.css","arcade.css","autos.js","barlow-2489eb4eeace.woff2","barlow.ttf","career.js","chakra-445ab9d5715c.woff2","chakra.ttf","challenge.js","citylife.js","cityscene.js","cockpit.js","combined.jpg","cover.webp","crazygames.html","dispatch.mp3","download.html","drive-pack-7c5e9c15ea6f.js","drive-pack-d4c874a8b680.js","drive.js","engine.js","fleet.js","free-roam.jpg","fuel.js","game.js","gameplay-video.html","highway-police-stop.js","holdings-pack-68550915f55a.js","holdings-pack-9fbad4f0bb73.js","holdings-pack-abdece6141e3.js","holdings-pack-fe61ccf90120.js","holdings-pack-ff9d80727721.js","holdings.js","host-pack-01532a612de9.js","host-pack-305ca41dd6cd.js","host-pack-e7a67b3c9752.js","host.js","icon.svg","ignition.js","index.html","junction-recovery.js","living.js","logo.svg","minute.jpg","mirrors.js","missions.js","north.js","parking.css","parking.js","phone.webp","pick-your-ride.jpg","precinct.js","privacy.html","rail-network.js","railway-experience.js","realism.css","realism.js","response-fleet.js","roadside.css","roadside.js","roam.js","school.js","screen-38c8b2c3c5a3.css","screen-c03ac072394f.css","signals.js","sky.js","sound.js","stage.js","station.css","station.js","style.css","tour.jpg","traffic-police-pack-4557be3b947f.js","traffic-police-pack-72a8750d9e7e.js","traffic-police-pack-d23846e88f2a.js","traffic-police.js","trailer.jpg","transmission.js","trips.js","video.html","weather-pack-6901697dbdc0.js","weather-pack-c4f0963726a6.js","weather.js","wheel.js","wheel.svg","world.js"]
base='https://escape-city-drift.vercel.app/'
folder=Path('decoded/assets/www')
def transfer(name):
    if name=='native.js': return name
    with urllib.request.urlopen(urllib.request.Request(base+name,headers={'User-Agent':'EscapeCityBuild/1.0'}),timeout=45) as r:
        if r.status!=200: raise RuntimeError(name+' status '+str(r.status))
        body=r.read()
    if name=='index.html':
        page=body.decode('utf-8')
        needle='<script src="host-pack-305ca41dd6cd.js" defer></script>'
        if 'src="native.js"' not in page:
            if needle not in page: raise RuntimeError('Native bootstrap anchor missing')
            page=page.replace(needle,'<script src="native.js" defer></script>\n'+needle,1)
        body=page.encode('utf-8')
    dest=folder/name;dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(body)
    return name
with ThreadPoolExecutor(max_workers=8) as pool:
    assert len(list(pool.map(transfer,NAMES)))==len(NAMES)
page=(folder/'index.html').read_text()
assert page.count('src="native.js"')==1
for src in re.findall(r'<(?:script|link)[^>]+(?:src|href)="([^"]+)"',page):
    f=src.split('?')[0]
    if f.startswith(('https://','http://','#')): continue
    if not (folder/f).is_file(): raise RuntimeError('Missing offline asset: '+src)
game=(folder/'roam.js').read_text()
assert 'curbX===126&&curbZ===-261?195:curbX' in game
assert 'if(x<86&&nearest(x,z,entry)' in game
assert 'East Point Skyloop Flyover' in game
assert "id:'skyloop'" in (folder/'trips.js').read_text()
original=Path('decoded/AndroidManifest.xml')
s=original.read_text()
old='com.abdulsamadahsan.escapecity'
new='com.abdulsamadahsan.escapecity.skylooptest'
assert s.count('package="'+old+'"')==1
s=s.replace('package="'+old+'"','package="'+new+'"')
for part in ['DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION','mobileadsinitprovider','androidx-startup']:
    s=s.replace(old+'.'+part,new+'.'+part)
assert 'android:label="Escape City Drift"' in s
s=s.replace('android:label="Escape City Drift"','android:label="Escape City Drift Skyloop"')
original.write_text(s)
yml=Path('decoded/apktool.yml')
y=yml.read_text()
assert "versionCode: '20432'" in y
y=y.replace("versionCode: '20432'","versionCode: '20433'")
assert "versionName: 2.4.24" in y
y=y.replace("versionName: 2.4.24","versionName: 2.4.24.1")
yml.write_text(y)
print('Bundled',len(NAMES),'game assets; old native shell preserved')
PY

for js in decoded/assets/www/*.js; do node --check "$js" >/dev/null; done
apktool b decoded -o unsigned.apk
zipalign -f 4 unsigned.apk aligned.apk
password="$(openssl rand -hex 16)"
keytool -genkeypair -noprompt -alias skyloop-test -keyalg RSA -keysize 3072 -validity 365 \
  -keystore test-signing.jks -storepass "$password" -keypass "$password" \
  -dname 'CN=Escape City Drift Skyloop Test, O=Samad Interactive, C=PK' >/dev/null 2>&1
apksigner sign --ks test-signing.jks --ks-key-alias skyloop-test \
  --ks-pass "pass:$password" --key-pass "pass:$password" \
  --out "$ROOT/dist/Escape-City-Drift-2.4.24-Skyloop-Fix-20433-Side-by-Side.apk" aligned.apk
unset password
apksigner verify --verbose "$ROOT/dist/Escape-City-Drift-2.4.24-Skyloop-Fix-20433-Side-by-Side.apk"
aapt dump badging "$ROOT/dist/Escape-City-Drift-2.4.24-Skyloop-Fix-20433-Side-by-Side.apk" | grep "^package: name='com.abdulsamadahsan.escapecity.skylooptest' versionCode='20433'"
python3 - "$ROOT/dist/Escape-City-Drift-2.4.24-Skyloop-Fix-20433-Side-by-Side.apk" original.apk <<'PY'
import sys,zipfile,hashlib
new,old=map(zipfile.ZipFile,sys.argv[1:])
for name in ('classes.dex','classes2.dex','assets/www/native.js'):
    assert hashlib.sha256(new.read(name)).digest()==hashlib.sha256(old.read(name)).digest(),name
for name in ('assets/www/rail-network.js','assets/www/station.js','assets/www/trips.js','assets/www/roam.js','assets/www/highway-police-stop.js'):
    assert name in new.namelist(),name
print('Original native code preserved; railway, GPS, police and flyover bundled')
PY
sha256sum "$ROOT/dist/Escape-City-Drift-2.4.24-Skyloop-Fix-20433-Side-by-Side.apk"
ls -lh "$ROOT/dist/Escape-City-Drift-2.4.24-Skyloop-Fix-20433-Side-by-Side.apk"
