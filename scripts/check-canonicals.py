"""Validate exact canonical link and sitemap semantics using HTML/XML parsers."""
import json
import sys
from pathlib import Path
from html.parser import HTMLParser
from xml.etree import ElementTree

class Head(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.head = False
        self.canonical = []
        self.og = []
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == 'head':
            self.head = True
        if tag == 'link' and 'canonical' in (values.get('rel') or '').lower().split():
            self.canonical.append((self.head, values.get('href'), len(attrs) == len(values)))
        if tag == 'meta' and values.get('property') == 'og:url':
            self.og.append(values.get('content'))
    def handle_endtag(self, tag):
        if tag == 'head':
            self.head = False

def locations(path):
    return [e.text for e in ElementTree.parse(path).getroot().iter() if e.tag.split('}')[-1] == 'loc']

def verify(root, routes):
    errors = []
    maps = {}
    for key, file in [('primary','sitemap.xml'),('blog','blog/sitemap.xml')]:
        try:
            maps[key] = locations(root / file)
        except (OSError, ElementTree.ParseError):
            errors.append('Invalid sitemap: ' + file)
            maps[key] = []
    for route in routes:
        file = route['file']
        expected = 'https://ankit-parekh.org' + route['path']
        parser = Head()
        try:
            parser.feed((root / file).read_text(encoding='utf-8'))
            parser.close()
        except (OSError, UnicodeError):
            errors.append('Missing or invalid ' + file)
            continue
        if parser.canonical != [(True, expected, True)]:
            errors.append('Canonical mismatch: ' + file)
        if parser.og and parser.og != [expected]:
            errors.append('Open Graph URL mismatch: ' + file)
        sitemap = maps['blog' if route['path'].startswith('/blog/') and route['path'] != '/blog/' else 'primary']
        if route['index'] and sitemap.count(expected) != 1:
            errors.append('Sitemap route missing or duplicated: ' + file)
        if not route['index'] and expected in maps['primary'] + maps['blog']:
            errors.append('Non-indexable route listed: ' + file)
    return errors

if __name__ == '__main__':
    print(json.dumps(verify(Path(sys.argv[1]), json.load(sys.stdin))))
