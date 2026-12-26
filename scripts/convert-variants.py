from PIL import Image
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
def convert(p):
 dest=Path('site-match/dist')/p.with_suffix('.webp')
 if dest.exists():return
 im=Image.open(p).convert('RGBA')
 im.thumbnail((384,384))
 im.save(dest,quality=85)
for folder in ['home','art']:
 with ThreadPoolExecutor(6) as pool:list(pool.map(convert,Path(folder).glob('*.png')))
 print(folder,len(list((Path('site-match/dist')/folder).glob('*.webp'))))
