import importlib.util
import pathlib
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("generator", pathlib.Path(__file__).with_name("generate-article.py"))
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)

def draft(words=90):
    return {"title":"An illustrative architecture validation plan",
            "description":"A practical approach to evaluating a proposed system using clear evidence boundaries.",
            "sections":[{"heading":f"Section {i}","text":" ".join(["word"]*words),"code":""} for i in range(5)],
            "sources":["1"]}

SOURCES=[{"id":"1","excerpt":"fixture","url":"https://example.com"}]
APPROVED={"approved":True,"score":90,"blockers":[]}

class RepairTests(unittest.TestCase):
    def test_short_draft_repaired(self):
        with patch.object(g,"model",side_effect=[draft(20),draft(),APPROVED]) as model:
            self.assertEqual(g.generate_reviewed("topic",SOURCES,[])["title"],draft()["title"])
            self.assertEqual(model.call_count,3)
            self.assertIn("100 prose words",model.call_args_list[1].args[1]["repair"])
    def test_three_short_drafts_hold(self):
        with patch.object(g,"model",return_value=draft(20)) as model:
            with self.assertRaisesRegex(ValueError,"three bounded"):
                g.generate_reviewed("topic",SOURCES,[])
            self.assertEqual(model.call_count,3)
    def test_editor_hold_then_repair(self):
        with patch.object(g,"model",side_effect=[draft(),{"approved":False},draft(),APPROVED]) as model:
            g.generate_reviewed("topic",SOURCES,[])
            self.assertEqual(model.call_count,4)
    def test_provider_failure_not_retried(self):
        with patch.object(g,"model",side_effect=RuntimeError("Provider HTTP 403")) as model:
            with self.assertRaisesRegex(RuntimeError,"403"):
                g.generate_reviewed("topic",SOURCES,[])
            self.assertEqual(model.call_count,1)
    def test_invalid_section_rejected(self):
        a=draft()
        a["sections"][0]=None
        with self.assertRaisesRegex(ValueError,"Section schema"):
            g.validate(a,SOURCES,[])
if __name__ == "__main__":
    unittest.main()
