"""Rebuild Local Voice with verified local files or pinned upstream assets."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import tarfile
import urllib.request
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
EXT = ROOT / 'extension'
REVISIONS = {
    'whisper-tiny.en': '794207fec2761281fe63a23a94b7e9f53a4efbc1',
    'whisper-base.en': '51eefc0af78b103839eda9e7e4f4186acc6517fe',
}
RUNTIME = 'https://registry.npmjs.org/@huggingface/transformers/-/transformers-3.8.1.tgz'


def download(url):
    print('Fetching', url, flush=True)
    with urllib.request.urlopen(url, timeout=180) as response:
        return response.read()


def from_upstream(names):
    with tarfile.open(fileobj=io.BytesIO(download(RUNTIME)), mode='r:gz') as tar:
        for name in names:
            if name.startswith('vendor/'):
                yield name, tar.extractfile('package/dist/' + Path(name).name).read()
    for name in names:
        if name.startswith('models/'):
            _, org, model, path = name.split('/', 3)
            url = f'https://huggingface.co/{org}/{model}/resolve/{REVISIONS[model]}/{path}'
            yield name, download(url)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--assets-from', type=Path, help='Use model and runtime files from a previous release ZIP offline')
    parser.add_argument('--out', type=Path, default=ROOT / 'dist')
    args = parser.parse_args()
    version = json.loads((EXT / 'manifest.json').read_text(encoding='utf-8'))['version']
    hashes = json.loads((ROOT / 'assets.json').read_text(encoding='utf-8'))
    args.out.mkdir(exist_ok=True, parents=True)
    dest = args.out / f'LocalVoice-{version}.zip'
    if dest.exists():
        parser.error('Output exists. Choose a new directory with --out.')
    def read_archive():
        with ZipFile(args.assets_from) as source:
            for name in hashes:
                yield name, source.read(name)
    assets = {}
    for name, data in read_archive() if args.assets_from else from_upstream(hashes):
        if hashlib.sha256(data).hexdigest() != hashes[name]:
            raise ValueError(f'Unexpected SHA-256 for {name}')
        assets[name] = data
    if assets.keys() != hashes.keys():
        raise ValueError('Some assets are missing')
    files = {path.relative_to(EXT).as_posix(): path.read_bytes()
             for path in EXT.rglob('*') if path.is_file() and not path.is_symlink()
             and not any(part.startswith('.') for part in path.relative_to(EXT).parts)}
    files.update(assets)
    with ZipFile(dest, 'x', ZIP_DEFLATED, compresslevel=3) as bundle:
        for name in sorted(files):
            bundle.writestr(name, files[name])
    print('Built', dest)


if __name__ == '__main__':
    main()
