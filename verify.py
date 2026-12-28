"""Compare public v58 files with the current site. Never reads user photos."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
from urllib.error import URLError

BASE = "https://pokemon-match-tw-1025.rexbeariu.chatgpt.site/"
ROOT = Path(__file__).resolve().parent
BINARY = {
    "multi.bin": "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0",
    "person.bin": "7177898bfb40f52b40e676905c4e094cc2f629482e66e51e454623389e1c4c58",
}


def check(name):
    try:
        with urlopen(BASE + ("" if name == "index.html" else name), timeout=25) as response:
            live = response.read()
        if name in BINARY:
            ok = sha256(live).hexdigest() == BINARY[name] == sha256((ROOT / name).read_bytes()).hexdigest()
        else:
            local = (ROOT / name).read_bytes()
            ok = live == local
            if not ok:
                pos = next((i for i, (a, b) in enumerate(zip(local, live)) if a != b),
                           min(len(local), len(live)))
                print(name, "first differing byte", pos)
                extra = len(live) - len(local)
                if (name == "index.html" and extra > 0
                        and live[pos + extra:] == local[pos:]
                        and b"/cdn-cgi/challenge-platform/" in live[pos:pos + extra]):
                    print("Single insertion with Cloudflare challenge marker,", extra,
                          "bytes. All remaining bytes match. Still counted as DIFF.")
        print("OK" if ok else "DIFF", name)
        return ok
    except (OSError, URLError) as error:
        print("ERROR", name, error)
        return False


if __name__ == "__main__":
    files = [p.name for p in ROOT.iterdir() if p.suffix in {".html", ".js", ".css", ".webmanifest", ".txt"}]
    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(check, sorted(files) + list(BINARY)))
    print(sum(results), "of", len(results), "identical")
    raise SystemExit(0 if all(results) else 1)
