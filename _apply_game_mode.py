"""Apply the K2 Game Mode assets to standalone playable root HTML files.

Run without arguments to update games, or --check to validate idempotently.
Game-authored native page zoom is preserved via data-k2-native-zoom on <html>.
The game code itself must implement camera, map, and other in-game zoom.
"""
from pathlib import Path
import argparse
import re

ROOT = Path(__file__).resolve().parent
EXCLUDED = {'index.html', 'back-it-up.html', 'rig-master-articulated-precision.html', 'crazy-kitchen.html', 'apex-daily.html'}
VIEWPORT = re.compile(rb'<meta\b[^>]*\bname\s*=\s*(?:["\']viewport["\']|viewport\b)[^>]*>', re.I)
CONTENT = re.compile(rb'(\bcontent\s*=\s*)(["\'])(.*?)\2', re.I | re.S)
HTML = re.compile(rb'<html\b[^>]*>', re.I)
CSS = b'<link rel="stylesheet" href="./vendor/k2-game-mode.css">'
JS = b'<script defer src="./vendor/k2-game-mode.js"></script>'
NATIVE_ZOOM = re.compile(rb'\bdata-k2-native-zoom\b', re.I)

def update(source: bytes, filename: str) -> bytes:
    # Drop Zone explicitly permits up to 5x native page zoom in its original
    # viewport; do not change that choice. Other camera/puzzle zoom uses input
    # handlers, independent of browser visual-viewport scaling.
    html = HTML.search(source)
    if filename == 'drop-zone.html' and html and not NATIVE_ZOOM.search(html[0]):
        source = source[:html.end()-1] + b' data-k2-native-zoom' + source[html.end()-1:]
        html = HTML.search(source)
    native_zoom = bool(html and NATIVE_ZOOM.search(html[0]))
    viewport = VIEWPORT.search(source)
    if not viewport:
        raise ValueError(f'{filename}: missing viewport meta tag')
    tag = viewport[0]
    content = CONTENT.search(tag)
    if not content:
        raise ValueError(f'{filename}: malformed viewport content')
    if not native_zoom:
        fields = content[3].split(b',')
        normalized = []
        for field in fields:
            key = field.strip().split(b'=', 1)[0].strip().lower()
            if key in {b'maximum-scale', b'user-scalable'}:
                continue
            normalized.append(field)
        # Retain the game's width, initial scale, safe-area settings, etc.
        normalized.extend([b'maximum-scale=1', b'user-scalable=no'])
        value = b','.join(normalized)
        tag = tag[:content.start(3)] + value + tag[content.end(3):]
    missing = []
    if CSS not in source:
        missing.append(CSS)
    if JS not in source:
        missing.append(JS)
    newline = b'\r\n' if b'\r\n' in source[:2048] else b'\n'
    extra = newline + newline.join(missing) if missing else b''
    if extra and source[viewport.end():viewport.end()+1] not in (b'\n', b'\r'):
        extra += newline
    result = source[:viewport.start()] + tag + extra + source[viewport.end():]
    assert result.count(CSS) == 1, f'{filename}: duplicate stylesheet'
    assert result.count(JS) == 1, f'{filename}: duplicate script'
    return result

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    files = sorted(p for p in ROOT.glob('*.html') if p.name not in EXCLUDED)
    changed = []
    for path in files:
        old = path.read_bytes()
        new = update(old, path.name)
        if new != old:
            changed.append(path.name)
            if not args.check:
                path.write_bytes(new)
    if args.check and changed:
        raise SystemExit(f'Missing or incorrect K2 Game Mode: {", ".join(changed)}')
    print(f'K2 Game Mode: {len(files)} games validated; {len(changed)} updated.')

if __name__ == '__main__':
    main()
