"""Genera icon.png (512×512) e icon.ico (16–256 px) a partir del emblema circular de Grupo FNG.
Uso: python3 -I scripts/generar-iconos.py ../src/assets/emblema.png build"""
import sys
from PIL import Image
em = Image.open(sys.argv[1]).convert('RGBA')
lienzo = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
lado = 460  # deja un margen transparente de ~10 %
em = em.resize((lado, lado), Image.LANCZOS)
lienzo.paste(em, ((512 - lado) // 2, (512 - lado) // 2), em)
lienzo.save(f'{sys.argv[2]}/icon.png')
lienzo.save(f'{sys.argv[2]}/icon.ico', sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
print('icon.png 512x512 + icon.ico 7 tamaños')
