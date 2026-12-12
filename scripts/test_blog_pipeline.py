"""Exercise the actual repository templates through two synthetic publications."""
import importlib.util
import json
import pathlib
import re
import shutil
import tempfile
import unittest
import xml.etree.ElementTree as ET
from unittest.mock import patch

def load(name, file):
    spec=importlib.util.spec_from_file_location(name, pathlib.Path(__file__).with_name(file))
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

g=load("pipeline_generator","generate-article.py")
v=load("pipeline_verifier","verify-blog-candidate.py")
ROOT=pathlib.Path(__file__).resolve().parents[1]
SOURCES=[{"id":"1","excerpt":"Synthetic evidence: typed interfaces and explicit failure handling.","url":"https://github.com/example/project/blob/0000000000000000000000000000000000000000/README.md"}]
APPROVED={"approved":True,"score":95,"blockers":[]}

def draft(title):
    prose=("This synthetic fixture exercises the rendering contract for an illustrative engineering workflow. "
           "The proposed design separates interface contracts from operational validation and uses a bounded decision process. "
           "The example describes a possible implementation, not a claim about a production system. ")
    return {"title":title,"description":"A reproducible synthetic publication fixture for checking article metadata, escaped examples and navigation.",
            "sections":[{"heading":f"Validation area {i}","text":prose*3,"code":"<script>fixture()</script>" if i==0 else ""} for i in range(5)],
            "sources":["1"]}

class PipelineTests(unittest.TestCase):
    def test_real_templates_generate_review_render_index_and_seo(self):
        with tempfile.TemporaryDirectory(prefix="synthetic-blog-") as directory:
            root=pathlib.Path(directory)
            for filename in ("index.html","privacy.html","sitemap.xml","robots.txt"):
                shutil.copy2(ROOT/filename,root/filename)
            for name in ("blog","open-source-projects"):
                shutil.copytree(ROOT/name,root/name)
            blog=root/"blog"
            old_articles={p:p.read_bytes() for p in (blog/"articles").glob("*/index.html")}
            with patch.object(g,"ROOT",root),patch.object(g,"BLOG",blog):
                items=ET.parse(blog/"feed.xml").getroot().findall("./channel/item")
                titles=[x.findtext("title") for x in items]
                descriptions=[x.findtext("description") for x in items]
                a=draft(r"Synthetic rendering fixture: contracts & path C:\example")
                with patch.object(g,"model",side_effect=[a]) as model:
                    article=g.generate_reviewed("fixture",SOURCES,titles,descriptions)
                    self.assertEqual(model.call_count,1)
                g.publish(article,"2099-01-01","frontend-engineering",SOURCES,slot=1)
                with self.assertRaisesRegex(ValueError,"Existing article slot"):
                    g.publish(article,"2099-01-01","frontend-engineering",SOURCES,slot=1)
                with self.assertRaisesRegex(ValueError,"Existing article slot"):
                    g.publish(draft("Different title for same slot"),"2099-01-01","frontend-engineering",SOURCES,slot=1)
                second=draft("Synthetic operational boundaries for agent governance")
                second["description"]="An independent synthetic fixture for a second publication across a different engineering category."
                with patch.object(g,"model",side_effect=[second]):
                    article=g.generate_reviewed("fixture",SOURCES,titles+[a["title"]],descriptions+[a["description"]])
                g.publish(article,"2099-01-01","ai-engineering",SOURCES,slot=2)
                self.assertEqual(len(list((blog/"articles").glob("2099-01-01-s*-*/index.html"))),2)
                self.assertEqual(len(list((blog/"articles").glob("*/index.html"))),len(old_articles)+2)
                for path,content in old_articles.items():
                    self.assertEqual(path.read_bytes(),content)
                v.verify(root,rebuild_search=True)
                for path in (blog/"articles").glob("2099-*/index.html"):
                    page=path.read_text()
                    self.assertIn("AI-assisted editorial content",page)
                    self.assertIn('href="' + SOURCES[0]["url"] + '" target="_blank" rel="noopener noreferrer"',page)
                    self.assertIn("&lt;script&gt;fixture()&lt;/script&gt;",page)
                    self.assertNotIn("<script>fixture()",page)
                    graph=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',page,re.S)[1])["@graph"]
                    self.assertEqual(graph[0]["editor"]["@id"],g.ORIGIN+"/#person")
                    self.assertEqual(graph[0]["mainEntityOfPage"],graph[0]["url"])
                feed=ET.parse(blog/"feed.xml").getroot().findall("./channel/item")
                self.assertEqual(len(feed),len(old_articles)+2)
                self.assertEqual(len({item.findtext("link") for item in feed}),len(feed))
                for path in [blog/"index.html",*(blog/"category").glob("*/index.html")]:
                    page=path.read_text()
                    data=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',page,re.S)[1])
                    node=data if data.get("@type")=="CollectionPage" else next(x for x in data["@graph"] if x["@type"]=="CollectionPage")
                    entries=node["mainEntity"]["itemListElement"]
                    self.assertEqual(len(entries),page.count('<article class="card">'))
                    self.assertEqual([x["position"] for x in entries],list(range(1,len(entries)+1)))

if __name__ == "__main__":
    unittest.main()
