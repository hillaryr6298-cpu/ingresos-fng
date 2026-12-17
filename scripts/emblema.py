"""Recorta el emblema circular del logo de Grupo FNG (fondo transparente) para la barra lateral y el ícono.
Uso: python3 -I scripts/emblema.py assets/logo-grupo-fng.png src/assets/emblema.png"""
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
px = im.load(); W, H = im.size
xs, ys = [], []
for y in range(H):
    for x in range(W):
        r, g, b = px[x, y]
        if r > 200 and 60 < g < 140 and b < 100 and x < 150:  # naranja del emblema (solo la zona izquierda)
            xs.append(x); ys.append(y)
x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
lado = max(x1 - x0, y1 - y0) + 6
cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
caja = (cx - lado // 2, cy - lado // 2, cx + lado // 2 + 1, cy + lado // 2 + 1)
em = im.crop(caja).resize((lado * 8, lado * 8), Image.LANCZOS).convert('RGBA')
# el blanco del fondo pasa a transparente (más blanco = más transparente)
datos = [(r, g, b, max(0, min(255, int((255 - min(r, g, b)) * 3.2)))) if min(r, g, b) > 150 else (r, g, b, 255) for r, g, b, _ in em.getdata()]
em.putdata(datos)
em.save(sys.argv[2])
print('emblema', em.size, 'desde', caja)

# Logo completo recortado a su contenido (si se pide un tercer argumento) y con el blanco transparente.
if len(sys.argv) > 3:
    cajas = [(x, y) for y in range(H) for x in range(W) if min(px[x, y]) < 235]
    lx0, lx1 = min(c[0] for c in cajas), max(c[0] for c in cajas)
    ly0, ly1 = min(c[1] for c in cajas), max(c[1] for c in cajas)
    lg = im.crop((lx0 - 4, ly0 - 4, lx1 + 5, ly1 + 5))
    lg = lg.resize((lg.width * 4, lg.height * 4), Image.LANCZOS).convert('RGBA')
    lg.putdata([(r, g, b, max(0, min(255, int((255 - min(r, g, b)) * 3.2)))) if min(r, g, b) > 150 else (r, g, b, 255) for r, g, b, _ in lg.getdata()])
    lg.save(sys.argv[3])
    print('logo', lg.size)
