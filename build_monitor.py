"""Build a portable monitor with no data files or network dependencies."""
from pathlib import Path
import re

root = Path(__file__).resolve().parent
def read(name):
    return (root / 'web' / name).read_text(encoding='utf-8')

page = re.sub(r'<nav>.*?</nav>', '', read('monitor.html'))
page = page.replace('<link rel="stylesheet" href="monitor.css">', '<style>'+read('monitor.css')+'</style>')
for source in ('baselines.js', 'monitor.js'):
    page = page.replace(f'<script src="{source}"></script>', '<script>'+read(source)+'</script>')
(root / 'MPM-Live.html').write_text(page, encoding='utf-8')
