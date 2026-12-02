"""Shared candidate checks for live generation and synthetic integration tests."""
import argparse
import gzip
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

SCRIPTS = Path(__file__).resolve().parent
ROOT = SCRIPTS.parent
PAGEFIND_VERSION = "1.6.0"

def run(root, script, *args):
    subprocess.run(["node", str(SCRIPTS / script), *map(str, args)], cwd=root, check=True, timeout=90)

def check_search(root):
    index = root / "blog/pagefind"
    entry = json.loads((index / "pagefind-entry.json").read_text())
    expected = {"/blog/" + p.relative_to(root / "blog").as_posix().removesuffix("index.html")
                for p in (root / "blog/articles").glob("*/index.html")}
    if entry["version"] != PAGEFIND_VERSION:
        raise ValueError("Unexpected Pagefind version")
    if sum(lang["page_count"] for lang in entry["languages"].values()) != len(expected):
        raise ValueError("Search index article count mismatch")
    urls = set()
    for fragment in (index / "fragment").glob("*.pf_fragment"):
        with gzip.open(fragment, "rb") as f:
            data = f.read(2_000_001)
        if len(data) > 2_000_000 or not data.startswith(b"pagefind_dcd"):
            raise ValueError("Invalid search fragment")
        obj = json.loads(data[len(b"pagefind_dcd"):])
        url = obj["url"]
        if url.endswith("/index.html"):
            url = url.removesuffix("index.html")
        if not url.endswith("/"):
            url += "/"
        urls.add(url)
    if urls != expected:
        raise ValueError("Search result URLs do not match canonical article routes")
    print(f"PASS Pagefind {PAGEFIND_VERSION}: {len(urls)} canonical blog article URLs", flush=True)

def verify(root=ROOT, rebuild_search=False):
    root = Path(root).resolve()
    run(root, "check-blog.mjs")
    if rebuild_search:
        shutil.rmtree(root / "blog/pagefind")
        subprocess.run(["npx", "--yes", "pagefind@" + PAGEFIND_VERSION,
                        "--site", ".", "--glob", "blog/articles/**/index.html",
                        "--output-subdir", "blog/pagefind"], cwd=root, check=True, timeout=180)
    check_search(root)
    run(root, "check-blog.mjs")
    run(root, "apply-blog-chrome.mjs", "--check")
    run(root, "optimize-blog-seo.mjs", "--check")
    with tempfile.TemporaryDirectory(prefix="blog-stage-") as directory:
        stage = Path(directory)
        for file in ("index.html", "sitemap.xml"):
            shutil.copy2(root / file, stage / file)
        for name in ("blog", "open-source-projects"):
            shutil.copytree(root / name, stage / name)
        run(root, "apply-blog-chrome.mjs", stage)
        run(root, "optimize-blog-seo.mjs", stage)
        run(root, "check-search-appearance.mjs", stage)
    print("PASS complete candidate publication and staged SEO checks", flush=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--rebuild-search", action="store_true")
    args = parser.parse_args()
    verify(rebuild_search=args.rebuild_search)
