#!/usr/bin/env python3
"""Create a standalone HTML5 portal ZIP from the hosted Escape City Drift site/ tree.
The source tree is never modified. No gameplay JS is edited or reformatted.
"""
from __future__ import annotations
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import urllib.request
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

SOURCE = Path('site')
DIST = Path('dist')
VERSION = '2.4.27'
ARCHIVE = f'Escape-City-Drift-v{VERSION}-HTML5-Portal.zip'
VENDOR = {
    'https://oorkgpe7vvrbkp97.public.blob.vercel-storage.com/escape-city-drift/source/v2.4.26/holdings-pack-pump-2426.js': 'portal-assets/holdings-pack-pump-2426.js',
    'https://oorkgpe7vvrbkp97.public.blob.vercel-storage.com/escape-city-drift/source/v2.4.26/fuel-experience.js': 'portal-assets/fuel-experience.js',
}
EXCLUDED_PAGES = {
    'download.html', 'apk-20442.html', 'video.html', 'gameplay-video.html',
    '3d-screenshots.html', 'graphics-v2-download.html', 'crazygames.html',
}
EXCLUDED_EXTENSIONS = {'.apk', '.mp4', '.zip'}


def adjust_html(raw: str) -> str:
    # The public main page already has these two controls removed. Its separate
    # City Life page is also cleaned for this export, without touching gameplay.
    raw = re.sub(r'<style>\s*#betaInvite\b.*?</style>', '', raw, flags=re.S)
    raw = re.sub(r'\s*<form\b[^>]*\bid="betaInvite"[^>]*>.*?</form>', '', raw, flags=re.S)
    raw = re.sub(r'\s*<button\b[^>]*\bdata-go="fullscreen"[^>]*>.*?</button>', '', raw, flags=re.S)
    # Remove Vercel's feedback scripts from the export only.
    raw = re.sub(r'<script\s+async\s+data-explicit-opt-in="true"[^>]*></script>', '', raw)
    return raw


class Refs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = []
        self.remote_scripts = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        paths = []
        if tag in {'script', 'img', 'audio', 'video', 'source'}:
            paths.append(attrs.get('src'))
        if tag == 'source':
            paths += [p.strip().split()[0] for p in (attrs.get('srcset') or '').split(',') if p.strip()]
        if tag == 'link' and any(word in (attrs.get('rel') or '') for word in ('stylesheet', 'preload', 'icon')):
            paths.append(attrs.get('href'))
        for val in paths:
            if not val or val.startswith(('data:', 'blob:')):
                continue
            url = urlsplit(val)
            if url.scheme in ('http', 'https') or val.startswith('//'):
                if tag == 'script':
                    self.remote_scripts.append(val)
                continue
            if url.scheme:
                continue
            path = unquote(url.path)
            if path:
                self.paths.append(path)


def build():
    if not SOURCE.is_dir():
        raise SystemExit('ERROR: site/ not present; run from repository root.')
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir()
    excluded = []
    with tempfile.TemporaryDirectory(prefix='ecd-platform-') as tmp:
        staging = Path(tmp)
        for p in sorted(SOURCE.rglob('*')):
            if not p.is_file():
                continue
            relative = p.relative_to(SOURCE)
            if 'downloads' in relative.parts or 'api' in relative.parts or p.name == 'vercel.json' or p.name in EXCLUDED_PAGES or p.suffix.lower() in EXCLUDED_EXTENSIONS:
                excluded.append(relative.as_posix())
                continue
            target = staging / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            if p.suffix.lower() == '.html':
                target.write_text(adjust_html(p.read_text(encoding='utf-8')), encoding='utf-8')
            else:
                shutil.copyfile(p, target)
        # In the hosted source the City Life stylesheet refers to .ttf fonts by
        # local filename, while the original fonts are stored at the site root.
        # Copy existing licensed font bytes; do not change CSS or game logic.
        for font_name in ('barlow.ttf', 'chakra.ttf'):
            career_font = staging / 'city-life' / font_name
            if not career_font.is_file():
                shutil.copyfile(staging / font_name, career_font)
        home = staging / 'index.html'
        raw = home.read_text(encoding='utf-8')
        if f'application-version" content="{VERSION}"' not in raw:
            raise ValueError('Unexpected version: refusing to package a different release')
        for url, relative in VENDOR.items():
            if raw.count(url) != 1:
                raise ValueError(f'Expected exactly one external game script reference: {url}')
            request = urllib.request.Request(url, headers={'User-Agent': 'EscapeCityDrift-PortalExport/1.0'})
            with urllib.request.urlopen(request, timeout=30) as response:
                js = response.read()
            if len(js) < 500 or b'<html' in js[:1024].lower():
                raise ValueError(f'External asset is missing or is HTML: {url}')
            target = staging / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(js)
            home_text = home.read_text(encoding='utf-8')
            home.write_text(home_text.replace(url, relative), encoding='utf-8')
        if not (staging / 'city-life' / 'career.html').is_file():
            raise ValueError('City Life Career page missing')
        htmls = list(staging.rglob('*.html'))
        unresolved = []
        remote = []
        for html in htmls:
            page = html.read_text(encoding='utf-8')
            if 'betaInvite' in page or 'data-go="fullscreen"' in page:
                raise ValueError(f'Old buttons remain in {html.relative_to(staging)}')
            parser = Refs()
            parser.feed(page)
            remote += [(str(html.relative_to(staging)), x) for x in parser.remote_scripts]
            for ref in parser.paths:
                resolved = (staging / ref.lstrip('/') if ref.startswith('/') else html.parent / ref).resolve()
                if not resolved.is_relative_to(staging.resolve()) or not resolved.is_file():
                    unresolved.append((str(html.relative_to(staging)), ref))
        if remote or unresolved:
            raise ValueError('Missing/bad resources: ' + json.dumps({'remote_scripts': remote, 'missing': unresolved})[:5000])
        css_missing = []
        for sheet in staging.rglob('*.css'):
            for match in re.finditer(r'url\\(\\s*([^)]+?)\\s*\\)', sheet.read_text(encoding='utf-8')):
                value = match.group(1).strip(' \\t\\r\\n\\\"\\'')
                if not value or value.startswith(('data:', 'blob:', 'http:', 'https:', '#')):
                    continue
                target = (sheet.parent / unquote(urlsplit(value).path)).resolve()
                if not target.is_relative_to(staging.resolve()) or not target.is_file():
                    css_missing.append((str(sheet.relative_to(staging)), value))
        if css_missing:
            raise ValueError('Missing CSS assets: ' + json.dumps(css_missing[:25]))
        all_files = sorted(x for x in staging.rglob('*') if x.is_file())
        size = sum(x.stat().st_size for x in all_files)
        if not 1 <= len(all_files) <= 1000 or size > 250 * 1024 * 1024:
            raise ValueError(f'Portal size/file count outside expected bounds: {len(all_files)} files, {size} bytes')
        zipped = DIST / ARCHIVE
        with zipfile.ZipFile(zipped, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            for p in all_files:
                archive.write(p, arcname=p.relative_to(staging).as_posix())
        with zipfile.ZipFile(zipped) as archive:
            assert archive.testzip() is None
            assert 'index.html' in archive.namelist()
            assert 'city-life/career.html' in archive.namelist()
        for cover in ('cover.webp', 'phone.webp', 'logo.svg'):
            shutil.copyfile(staging / cover, DIST / cover)
        try:
            head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
        except Exception:
            head = 'unknown'
        report = {
            'game': 'Escape City Drift', 'version': VERSION,
            'source_ref': head, 'entrypoint': 'index.html',
            'files': len(all_files), 'extracted_bytes': size, 'zip_bytes': zipped.stat().st_size,
            'sha256': hashlib.sha256(zipped.read_bytes()).hexdigest(),
            'excluded_count': len(excluded), 'excluded_samples': excluded[:20],
            'local_script_references_verified': True,
            'no_removed_menu_controls_in_html': True,
            'backend_required_for_optional_multiplayer': 'Not included; recheck this mode on third-party hosts',
            'browser_gameplay_qa': 'PENDING - desktop and mobile manual playtesting',
            'platform_sdk': 'NOT INCLUDED - add after platform account/game ID is available',
        }
        (DIST / 'validation.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
        (DIST / 'PORTAL_UPLOAD_README.txt').write_text(
            'ESCAPE CITY DRIFT v2.4.27 - HTML5 portal upload\n\n'
            f'Upload: {ARCHIVE}\n'
            'The ZIP has index.html at its root. Do not upload the containing GitHub Actions artifact ZIP instead.\n'
            'Excluded deliberately: Android APKs, trailers/videos, Vercel serverless backend and download links.\n'
            'Includes: primary driving game, City Life Career, graphics, sound, controls, game assets,\n'
            'locally mirrored game JS dependencies and original font license files.\n\n'
            'CHECK BEFORE PUBLISHING:\n'
            '1. Test Play, Free Roam, Adventure, City Life, Stunts/Rivals/Career; desktop and mobile.\n'
            '2. Test no console errors; audio after tap; steering/horn/gear/pause; performance and progress.\n'
            '3. Saved progress belongs to each site origin and is not transferred from Vercel to a new host.\n'
            '4. Multiplayer/room API and platform-specific SDK are NOT part of this portable static package.\n'
            '5. CrazyGames Basic Launch: SDK is optional, approval requires QA.\n'
            '6. GameDistribution/GamePix/Poki: integrate and verify the respective required SDK and policies.\n'
            '7. Never advertise this as approved or live until the platform reviews it.\n\n'
            'Developer credit: Developed by Syed Abdul Samad Ahsan | Samad Interactive\n',
            encoding='utf-8'
        )
        print(json.dumps(report, indent=2))


if __name__ == '__main__':
    build()
