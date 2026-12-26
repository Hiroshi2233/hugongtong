import pathlib, sys

chars = set()
for cp in range(0x20, 0x7F):
    chars.add(chr(cp))
for cp in range(0xA0, 0x100):
    chars.add(chr(cp))
ranges = [(0x2000, 0x2070), (0x2190, 0x2200), (0x2460, 0x2500), (0x25A0, 0x2600), (0x3000, 0x3040), (0xFF00, 0xFFF0)]
for a, b in ranges:
    for cp in range(a, b):
        chars.add(chr(cp))
# GB2312 全量
for hi in range(0xA1, 0xF8):
    for lo in range(0xA1, 0xFF):
        try:
            chars.add(bytes([hi, lo]).decode('gb2312'))
        except Exception:
            pass
# 项目源码里出现过的所有字符
root = pathlib.Path('src')
for p in root.rglob('*'):
    if p.is_file() and p.suffix in ('.ts', '.tsx', '.json', '.md'):
        try:
            chars.update(p.read_text(encoding='utf-8'))
        except Exception:
            pass

cps = sorted({ord(c) for c in chars if ord(c) >= 0x20 and ord(c) != 0x7F})
with open('.tmpfonts/unicodes.txt', 'w', encoding='utf-8') as f:
    for cp in cps:
        f.write('%04X\n' % cp)
print('codepoints:', len(cps))