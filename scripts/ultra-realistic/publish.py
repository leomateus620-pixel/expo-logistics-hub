"""Verify a staged bake, then move the local asset pointer last.

Only the exact files mentioned by the previous local manifest may be
pruned, and only if unmodified. Never delete assets on the CDN here.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

SOURCE = Path(__file__).resolve().parents[2]
DEFAULT = SOURCE/'public/maps/ultra-realistic'
INDEX = SOURCE/'src/features/commercial-map/ultra-realistic/package.generated.ts'
NAME = re.compile(r'[a-z0-9-]+\.([0-9a-f]{16})\.(?:json|bin|webp)')


def descriptor(path):
    return dict(file=path.name, bytes=path.stat().st_size, sha256=hashlib.sha256(path.read_bytes()).hexdigest())


def check(folder, info):
    match = NAME.fullmatch(info['file'])
    if not match or info['sha256'][:16] != match[1]:
        raise ValueError(info['file'])
    path = folder/info['file']
    if descriptor(path) != {k: info[k] for k in ('file', 'bytes', 'sha256')}:
        raise ValueError(f'Integrity mismatch: {path}')
    return path


def entries(folder, info, *, previous=False):
    m = json.loads(check(folder, info).read_bytes())
    if m['version'] not in ((5,6) if previous else (6,)) or m['extentM'] != 70000:
        raise ValueError('Incompatible landscape')
    files = [info, *m['essential'].values(), *m['refinements']]
    files.extend(m['horizon'][k] for k in ('aerial', 'optics', 'banks', 'valleys'))
    for f in files:
        check(folder, f)
    return {f['file']: f for f in files}


def replace(path, data):
    if path.is_file() and path.read_bytes() == data:
        return
    with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(data)
    tmp = Path(tmp.name)
    tmp.chmod(0o644)
    tmp.replace(path)


def publish(folder, apply, out=DEFAULT, pointer=INDEX):
    if folder.resolve() == out.resolve():
        raise ValueError('Use a separate staging directory')
    manifest, = folder.glob('manifest.*.json')
    current = descriptor(manifest)
    fresh = entries(folder, current)
    if fresh.keys() != {p.name for p in folder.iterdir()}:
        raise ValueError('Staging must contain exactly one complete bake')
    ts = pointer.read_text()
    start = ts.index('MANIFEST = ') + len('MANIFEST = ')
    end = ts.index(' as const', start)
    old = entries(out, json.loads(ts[start:end]),previous=True)
    credits = out/'creditos.html'
    html = credits.read_text()
    for name in fresh:
        stem = name.split('.')[0]
        html = re.sub(rf'{re.escape(stem)}\.[0-9a-f]{{16}}\.[a-z]+', name, html)
    if {p.group() for p in NAME.finditer(html)} - fresh.keys():
        raise ValueError('Credits have a dangling link')
    print(current, len(fresh), 'files,', sum(i['bytes'] for i in fresh.values()), 'bytes')
    if not apply:
        if fresh != old:
            raise ValueError('Different from checkout. Review sources before --apply.')
        print('Matches checkout')
        return
    for name, info in fresh.items():
        replace(out/name, (folder/name).read_bytes())
        check(out, info)
    replace(credits, html.encode())
    replace(pointer, (ts[:start]+json.dumps(current, indent=2)+ts[end:]).encode())
    for name in old.keys()-fresh.keys():
        check(out, old[name]).unlink()


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('stage', type=Path)
    cli.add_argument('--apply', action='store_true', help='Update the local checkout')
    args = cli.parse_args()
    publish(args.stage, args.apply)
