"""把 Google Fonts 的字体 CSS 落到本地：
只保留与当前文案字符相关的 unicode-range 分片，下载对应 woff2，url 改成相对路径。

改文案后重跑：python3 tools/fetch-fonts.py
"""
import hashlib
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'vendor', 'fonts')
SLICE_DIR = os.path.join(OUT_DIR, 'slices')

SOURCES = [
    ('title', 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@900&display=swap'),
    ('subtitle', 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400&display=swap'),
]

UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')


def get(url, binary=False, tries=3):
    # 走 curl：某些代理下 urllib 会被 reset
    import subprocess
    last = None
    for _ in range(tries):
        p = subprocess.run(['curl', '-s', '--http1.1', '--max-time', '40', '-A', UA, url],
                           capture_output=True)
        if p.returncode == 0 and p.stdout:
            return p.stdout if binary else p.stdout.decode('utf-8')
        last = p.returncode
    raise RuntimeError(f'下载失败 {url} (curl {last})')


def parse_range(spec):
    out = []
    for part in spec.split(','):
        part = part.strip().replace('U+', '')
        if not part:
            continue
        if '-' in part:
            a, b = part.split('-')
            out.append((int(a, 16), int(b, 16)))
        else:
            v = int(part, 16)
            out.append((v, v))
    return out


def covers(ranges, cp):
    return any(a <= cp <= b for a, b in ranges)


def main(text):
    chars = sorted(set(text))
    print('字符集:', ''.join(chars), f'({len(chars)} 个)')

    blocks = []
    os.makedirs(SLICE_DIR, exist_ok=True)

    for tag, css_url in SOURCES:
        css = get(css_url)
        matched = 0
        for block in re.findall(r'@font-face\s*{[^}]+}', css):
            m_range = re.search(r'unicode-range:\s*([^;]+);', block)
            m_url = re.search(r'url\((https://fonts\.gstatic\.com/[^)]+)\)', block)
            if not m_url:
                continue
            # 没有 unicode-range 的是整包，直接保留
            keep = True
            if m_range:
                ranges = parse_range(m_range.group(1))
                keep = any(covers(ranges, ord(c)) for c in chars)
            if not keep:
                continue

            data = get(m_url.group(1), binary=True)
            name = hashlib.sha1(m_url.group(1).encode()).hexdigest()[:10] + '.woff2'
            path = os.path.join(SLICE_DIR, name)
            if not os.path.exists(path):
                with open(path, 'wb') as f:
                    f.write(data)

            local = './slices/' + name
            blocks.append(re.sub(r'url\(https://fonts\.gstatic\.com/[^)]+\)', f'url({local})', block))
            matched += 1
        print(f'  {tag}: 命中 {matched} 个分片')

    css_out = '\n\n'.join(blocks)
    with open(os.path.join(OUT_DIR, 'noto.css'), 'w', encoding='utf-8') as f:
        f.write('/* 由 tools/fetch-fonts.py 生成，只含当前文案用到的分片 */\n\n' + css_out + '\n')

    total = sum(os.path.getsize(os.path.join(SLICE_DIR, n)) for n in os.listdir(SLICE_DIR))
    print(f'写出 vendor/fonts/noto.css，分片共 {total / 1024:.0f} KB')


if __name__ == '__main__':
    text = sys.argv[1] if len(sys.argv) > 1 else '言者无罪闻者足戒良药苦口利于病，忠言逆耳利于行'
    main(text)
