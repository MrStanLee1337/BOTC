"""Собирает src/ в один файл blood-on-the-clocktower.html (запуск: python build.py)."""
import pathlib

root = pathlib.Path(__file__).resolve().parent
src = root / 'src'
html = (src / 'shell.html').read_text(encoding='utf-8')
css = (src / 'style.css').read_text(encoding='utf-8')
js = '\n'.join((src / f).read_text(encoding='utf-8') for f in ['data.js', 'app.js', 'sheets.js'])
out = html.replace('/*CSS*/', css).replace('/*JS*/', js)
(root / 'blood-on-the-clocktower.html').write_text(out, encoding='utf-8')
print('ok', len(out), 'символов →', root / 'blood-on-the-clocktower.html')
