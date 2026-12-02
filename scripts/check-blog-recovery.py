"""Validate a daily candidate's commit boundary without executing its content."""
import datetime as dt
import re
import subprocess
import sys

def check(candidate, day, slot):
    if not re.fullmatch(r"[a-f0-9]{40}", candidate) or str(dt.date.fromisoformat(day)) != day or not re.fullmatch(r"0[1-9]|10",slot):
        raise ValueError("Invalid recovery inputs")
    def git(*args):
        return subprocess.check_output(["git", *args])
    paths = [p for p in git("diff", "--name-only", "-z", "HEAD", candidate).decode().split("\0") if p]
    allowed = re.compile(r"blog/(?:index\.html|feed\.xml|sitemap\.xml|category/[a-z-]+/index\.html|articles/[^/]+/index\.html|pagefind/[A-Za-z0-9_./-]+)")
    if not paths or any(not allowed.fullmatch(p) for p in paths):
        raise ValueError("Recovery candidate changes files outside generated blog content")
    required = {"blog/index.html", "blog/feed.xml", "blog/sitemap.xml"}
    added = [p for p in git("diff", "--diff-filter=A", "--name-only", "-z", "HEAD", candidate).decode().split("\0") if p]
    article = re.compile(r"blog/articles/" + re.escape(day) + "-s" + slot + r"-[a-z0-9]+(?:-[a-z0-9]+)*/index\.html")
    if not required <= set(paths) or len([p for p in added if article.fullmatch(p)]) != 1:
        raise ValueError("Recovery candidate does not contain a complete daily article")
    if any(p.startswith("blog/articles/") and (p not in added or not article.fullmatch(p)) for p in paths):
        raise ValueError("Recovery candidate modifies an existing article")
    print("Recovery diff verified: blog-only, one new daily article")

if __name__ == "__main__":
    check(*sys.argv[1:])
