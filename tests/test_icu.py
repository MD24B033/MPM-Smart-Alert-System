import gzip
from pathlib import Path
from struct import pack
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from io import BytesIO
import icu
from icu import barcelona, challenge


class TestImport(unittest.TestCase):
    def test_download_and_reuse(self):
        with TemporaryDirectory() as folder, patch.object(icu, 'ROOT', Path(folder)), patch('urllib.request.urlopen') as fetch:
            data = b'x' * 140000
            fetch.return_value = BytesIO(data)
            fetch.return_value.headers = {'Content-Length': str(len(data))}
            icu.download('training/demo.mat')
            icu.download('training/demo.mat')
            self.assertEqual((Path(folder) / 'demo.mat').read_bytes(), data)
            fetch.assert_called_once()

    def test_minutes(self):
        def packet(kind, data):
            return pack('<BI', kind, len(data)) + data
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'fixture.vital'
            with gzip.open(path, 'wb') as f:
                f.write(pack('<4sIH', b'VITA', 3, 10) + bytes(10))
                f.write(packet(0, pack('<HBBI', 1, 2, 1, 2) + b'HR'))
                for t, value in [(0, 70), (5, 80), (120, 90)]:
                    f.write(packet(1, pack('<HdHf', 10, t, 1, value)))
            self.assertEqual(barcelona(path)['channels']['HR'], [75, None, 90])

    def test_waveforms(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'sample.hea'
            path.write_text('sample 1 250 82500\nsample.mat 16+24 2/mV 16 0 6 6 0 II\n#False alarm')
            mat = path.with_suffix('.mat')
            mat.write_bytes(bytes(24) + pack('<h', 6) + bytes(82499*2))
            result = challenge(path)
            self.assertEqual(result['annotation'], 'False alarm')
            self.assertEqual(result['channels']['1 II (mV)'], [3] + [0]*74999)
            mat.write_bytes(bytes(24+82500*2))
            with self.assertRaises(ValueError):
                challenge(path)


if __name__ == '__main__':
    unittest.main()
