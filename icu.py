"""Small PhysioNet sample importer. Python 3.10+, standard library only."""
import argparse
import gzip
import json
import math
import statistics
import struct
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent / 'icu-data'
BCN = 'barcelona-sicu-signals/1.0.0/vitals/'
CINC = 'challenge-2015/1.0.0/training/'
SAMPLES = [BCN + f'vitals_{n:05}.vital' for n in (6, 9, 10)] + [
    CINC + name + ext for name in ('a103l', 'a104s', 'a105l') for ext in ('.hea', '.mat')]


def download(path):
    target = ROOT / Path(path).name
    if target.exists():
        print('  Already downloaded')
        return
    url = 'https://physionet.org/files/' + path
    with urllib.request.urlopen(url, timeout=45) as stream:
        total = int(stream.headers.get('Content-Length') or 0)
        data = bytearray()
        while chunk := stream.read(128 * 1024):
            data.extend(chunk)
            if len(data) > 32_000_000:
                raise ValueError('Unexpected download size')
            percent = f' ({len(data)*100/total:.0f}%)' if total else ''
            print(f'\r  {len(data)/1048576:.2f} MiB{percent}', end='', flush=True)
        print()
        if total and len(data) != total:
            raise ValueError('Incomplete download. Run again to retry.')
    if not data or len(data) > 32_000_000 or data.lstrip().startswith(b'<'):
        raise ValueError('Unexpected download')
    tmp = target.with_suffix('.part')
    tmp.write_bytes(data)
    tmp.replace(target)


def barcelona(path):
    tracks, points = {}, {}
    with gzip.open(path, 'rb') as f:
        magic, version, size = struct.unpack('<4sIH', f.read(10))
        if magic != b'VITA':
            raise ValueError('Invalid Vital header')
        f.read(size)
        while header := f.read(5):
            kind, size = struct.unpack('<BI', header)
            if size > 16_000_000:
                raise ValueError('Oversized packet')
            buf = f.read(size)
            if len(buf) != size:
                raise ValueError('Incomplete packet')
            if kind == 0:
                tid, typ, fmt, length = struct.unpack_from('<HBBI', buf)
                name = buf[8:8+length].decode().split('/')[-1]
                if typ == 2 and name in ('HR', 'PLETH_SAT_O2', 'SBP', 'RR', 'BP_MEAN'):
                    if fmt not in (1, 2):
                        continue  # No integer calibration assumed
                    tracks[tid] = (name, '<f' if fmt == 1 else '<d')
            elif kind == 1:
                length, stamp, tid = struct.unpack_from('<HdH', buf)
                if tid in tracks:
                    name, fmt = tracks[tid]
                    val, = struct.unpack_from(fmt, buf, length+2)
                    if math.isfinite(val) and math.isfinite(stamp):
                        points.setdefault(name, []).append((stamp, val))
    if not points:
        raise ValueError('No supported floating-point numeric tracks')
    start = min(t for series in points.values() for t, _ in series)
    channels = {}
    for name, series in points.items():
        bins = {}
        for t, val in series:
            minute = int((t-start)/60)
            if minute > 10080:
                raise ValueError('Unexpected time span')
            bins.setdefault(minute, []).append(val)
        channels[name] = [round(statistics.median(bins[i]), 3) if i in bins else None
                          for i in range(max(bins)+1)]
    return dict(source='Barcelona SICU', record=path.stem, step=60, channels=channels)


def challenge(path):
    lines = path.read_text(encoding='ascii').splitlines()
    record, count, hz, samples = lines[0].split()[:4]
    count, hz, samples = map(int, (count, hz, samples))
    if record != path.stem or hz != 250 or samples < 300*hz:
        raise ValueError('Expected a 250 Hz Challenge record')
    data = path.with_suffix('.mat').read_bytes()
    if len(data) != 24 + 2*count*samples:
        raise ValueError('Unexpected MAT length')
    channels = {}
    for i in range(count):
        fields = lines[i+1].split()
        if fields[:2] != [record+'.mat', '16+24'] or '(' in fields[2]:
            raise ValueError('Unsupported WFDB encoding')
        gain, unit = fields[2].split('/')
        zero = int(fields[4])
        raw = [x[0] for x in struct.iter_unpack('<h', data[24:])][i::count]
        if (sum(raw)-int(fields[6])) % 65536 or raw[0] != int(fields[5]):
            raise ValueError('WFDB checksum or initial sample mismatch')
        channels[f'{i+1} {fields[-1]} ({unit})'] = [
            None if x == -32768 else round((x-zero)/float(gain), 6) for x in raw[:300*hz]]
    return dict(source='Challenge 2015', record=record, step=1/hz, channels=channels,
                annotation=' / '.join(x[1:].strip() for x in lines if x.startswith('#')))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download', action='store_true')
    args = parser.parse_args()
    ROOT.mkdir(exist_ok=True)
    errors = []
    if args.download:
        for i, path in enumerate(SAMPLES, 1):
            print(f'[{i}/{len(SAMPLES)}] {Path(path).name} - checking PhysioNet or local copy...', flush=True)
            try:
                download(path)
            except (OSError, ValueError) as e:
                print(f'  Download failed: {e}', flush=True)
                errors.append(f'{path}: {e}')
    for pattern, reader in [('*.vital', barcelona), ('*.hea', challenge)]:
        for path in ROOT.glob(pattern):
            print(f'Converting {path.name}...', flush=True)
            try:
                record = reader(path)
                path.with_suffix('.json').write_text(json.dumps(record, allow_nan=False))
                print(f'  Ready: {path.stem}.json ({len(record["channels"])} channels)')
            except (OSError, ValueError, IndexError, EOFError, struct.error, ZeroDivisionError) as e:
                errors.append(f'{path.name}: {e}')
    if errors:
        raise SystemExit('\n'.join(errors))
    if not list(ROOT.glob('*.json')):
        raise SystemExit('No recordings. Use --download or add source files to icu-data.')


if __name__ == '__main__':
    main()
