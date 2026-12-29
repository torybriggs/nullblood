"""Makes the pictures that repeat over the stone of Heartstitch: python3 games/heartstitch/source/skins.py FOLDER
FOLDER has roots.jpg, bone.jpg and tissue.jpg (docs/showcase/maps). A skin multiplies the colors of a mesh, so its mean is 0.5 in
linear light. `keep` is the part of its own color, and `power` is its contrast. It needs ffmpeg and cwebp."""
import subprocess
import sys
import tempfile

SIDE = 512
LINEAR = [(v / 255 / 12.92 if v <= 10 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in range(256)]


def byte(v):
    v = min(max(v, 0.0), 1.0)
    return round(255 * (v * 12.92 if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055))


for name, keep, power in [('roots', 0.45, 0.85), ('bone', 0.5, 1.3), ('tissue', 0.6, 0.9)]:
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f'{sys.argv[1]}/{name}.jpg', '-vf', f'scale={SIDE}:{SIDE}:flags=area',
                          '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    texels = [[LINEAR[raw[i + k]] for k in range(3)] for i in range(0, len(raw), 3)]
    mean = [sum(t[k] for t in texels) / len(texels) for k in range(3)]
    out = bytearray()
    for t in texels:
        own = [t[k] / mean[k] for k in range(3)]
        gray = 0.3 * own[0] + 0.55 * own[1] + 0.15 * own[2]
        out += bytes(byte(0.5 * max(gray + (own[k] - gray) * keep, 0.01) ** power) for k in range(3))
    picture = tempfile.mktemp('.png')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{SIDE}x{SIDE}', '-i', '-', picture], input=bytes(out), check=True)
    subprocess.run(['cwebp', '-quiet', '-q', '80', picture, '-o', f'games/heartstitch/assets/{name}.webp'], check=True)
