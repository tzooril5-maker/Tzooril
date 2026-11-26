#!/usr/bin/env python3
"""Builds a single-page version of the app for hosting on claude.ai (dist/th-chef.html).

The regular app (index.html) stays the source of truth; this script inlines the
CSS and the JS modules, loads the two libraries from a CDN and the fonts from
Google Fonts, and sets a flag so files are saved through the host's save dialog.
Run: python3 tools/build_artifact.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist'
ORDER = ['utils', 'icons', 'store', 'calc', 'docs', 'app']

css = (ROOT / 'css/styles.css').read_text(encoding='utf-8')
css = re.sub(r'@font-face\s*\{[^}]*\}\s*', '', css)
css = css.replace('../assets/', 'assets/')

js_parts = []
for name in ORDER:
    src = (ROOT / f'js/{name}.js').read_text(encoding='utf-8')
    src = re.sub(r'^import .*? from .*?;\s*$', '', src, flags=re.M)
    src = re.sub(r'^export ', '', src, flags=re.M)
    js_parts.append(f'// ---- {name}.js ----\n{src}')
js = '\n'.join(js_parts).replace('</script', '<\\/script')

html = f"""<title>T.H אירועי שף</title>
<meta name="description" content="בניית תפריטים והצעות מחיר לאירועים">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@500;700&family=Heebo:wght@300;400;500;700&display=swap">
<style>
{css}
</style>
<div dir="rtl" lang="he">
  <a class="skip-link" href="#main">דילוג לתוכן הראשי</a>
  <div id="app" aria-busy="true"><div class="splash" role="status">טוען…</div></div>
  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <dialog id="modal" aria-labelledby="modal-title"></dialog>
</div>
<script>window.__CHEF_ARTIFACT__ = true; document.documentElement.lang = 'he'; document.documentElement.dir = 'rtl';</script>
<script src="https://cdn.jsdelivr.net/npm/docx@9.0.2/build/index.umd.js"></script>
<script src="https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.2/dist/html2pdf.bundle.min.js"></script>
<script type="module">
{js}
</script>
"""

DIST.mkdir(exist_ok=True)
(DIST / 'th-chef.html').write_text(html, encoding='utf-8')
print('wrote', DIST / 'th-chef.html', len(html.encode('utf-8')) // 1024, 'KB')
