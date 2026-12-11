import importlib.util
import os
import pathlib
import unittest
from unittest.mock import patch
from blog_provider import ProviderRateLimit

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
            self.assertEqual(g.generate_reviewed("topic",SOURCES,[],review=True)["title"],draft()["title"])
            self.assertEqual(model.call_count,3)
            self.assertIn("100 prose words",model.call_args_list[1].args[1]["repair"])

    def test_two_short_drafts_hold(self):
        with patch.object(g,"model",return_value=draft(20)) as model:
            with self.assertRaisesRegex(ValueError,"two bounded"):
                g.generate_reviewed("topic",SOURCES,[],review=True)
            self.assertEqual(model.call_count,2)

    def test_metadata_repaired_without_an_extra_model_call(self):
        a=draft()
        a["description"]="Too short"
        with patch.object(g,"model",side_effect=[a,APPROVED]) as model:
            result=g.generate_reviewed("topic",SOURCES,[],review=True)
            self.assertEqual(model.call_count,2)
            self.assertTrue(60 <= len(result["description"]) <= 180)
            self.assertEqual(result["sections"],a["sections"])

    def test_schema_failure_repaired(self):
        with patch.object(g,"model",side_effect=[{"article":draft()},draft(),APPROVED]) as model:
            g.generate_reviewed("topic",SOURCES,[],review=True)
            self.assertEqual(model.call_count,3)
            self.assertEqual(model.call_args_list[1].args[1]["repair"],"Article schema")

    def test_editor_hold_revises_once_then_approves(self):
        with patch.object(g,"model",side_effect=[draft(),{"approved":False,"score":40,"blockers":["unsupported_claim"]},draft(),APPROVED]) as model:
            g.generate_reviewed("topic",SOURCES,[],review=True)
            self.assertEqual(model.call_count,4)
            self.assertIn("Remove or qualify",model.call_args_list[2].args[1]["repair"][0])
            self.assertIn("previous_draft",model.call_args_list[2].args[1])

    def test_editor_permanent_hold(self):
        rejected={"approved":False,"score":40,"blockers":["unsafe_advice"]}
        with patch.object(g,"model",side_effect=[draft(),rejected,draft(),rejected]) as model:
            with self.assertRaises(g.EditorialHold):
                g.generate_reviewed("topic",SOURCES,[],review=True)
            self.assertEqual(model.call_count,4)

    def test_markdown_adapter(self):
        raw={"title":draft()["title"],"description":draft()["description"],"sources":["1"],
             "markdown":"\n\n".join("## Section "+str(i)+"\n"+" ".join(["word"]*90) for i in range(5))}
        a=g.parse_markdown(raw)
        g.validate(a,SOURCES,[])
        self.assertEqual(len(a["sections"]),5)
        self.assertEqual(a["sections"][0]["code"],"")
        raw["markdown"]="## Heading\n"+chr(96)*3+"python\nprint(1)"
        with self.assertRaisesRegex(ValueError,"Unsupported Markdown"):
            g.parse_markdown(raw)

    def test_source_heading_hint(self):
        self.assertEqual(g.topic_hint("TypeScript engineering",[{"excerpt":"## TypeScript compiler architecture"}]),"TypeScript compiler architecture")

    def test_provider_failure_not_retried(self):
        with patch.object(g,"model",side_effect=RuntimeError("Provider HTTP 403")) as model:
            with self.assertRaisesRegex(RuntimeError,"403"):
                g.generate_reviewed("topic",SOURCES,[],review=True)
            self.assertEqual(model.call_count,1)

    def test_429_honors_one_short_retry_after(self):
        with patch.object(g,"model",side_effect=[ProviderRateLimit(3),draft(),APPROVED]) as model, patch.object(g.time,"sleep") as sleep:
            g.generate_reviewed("topic",SOURCES,[],review=True)
            self.assertEqual(model.call_count,3)
            sleep.assert_called_once_with(4)

    def test_429_budget_exhausted(self):
        with patch.object(g,"model",side_effect=[ProviderRateLimit(1),draft(),ProviderRateLimit(1)]) as model, patch.object(g.time,"sleep") as sleep:
            with self.assertRaises(ProviderRateLimit):
                g.generate_reviewed("topic",SOURCES,[],review=True)
            self.assertEqual(model.call_count,3)
            sleep.assert_called_once_with(2)

    def test_429_missing_or_long_delay_fails_closed(self):
        for delay in (None,91):
            with patch.object(g,"model",side_effect=ProviderRateLimit(delay)) as model, patch.object(g.time,"sleep") as sleep:
                with self.assertRaises(ProviderRateLimit):
                    g.generate_reviewed("topic",SOURCES,[],review=True)
                self.assertEqual(model.call_count,1)
                sleep.assert_not_called()

    def test_strict_schemas_and_role_caps(self):
        env={"BLOG_API_BASE":"https://api.groq.com/openai/v1","BLOG_API_KEY":"fixture","BLOG_MODEL":"openai/gpt-oss-120b"}
        with patch.dict(os.environ,env,clear=True), patch("blog_provider.complete",side_effect=[g.json.dumps({"title":"Fixture title","description":"Fixture description","sources":["1"],"markdown":"## Section\nFixture prose"}),"{}"]) as complete:
            g.model(g.WRITER,{})
            g.model(g.EDITOR,{})
        writer,editor=[c.args[2] for c in complete.call_args_list]
        self.assertEqual(writer["max_completion_tokens"],3600)
        self.assertEqual(editor["max_completion_tokens"],700)
        self.assertEqual(writer["response_format"]["json_schema"]["schema"],g.ARTICLE_SCHEMA)
        self.assertEqual(editor["response_format"]["json_schema"]["schema"],g.REVIEW_SCHEMA)
        self.assertTrue(writer["response_format"]["json_schema"]["strict"])

    def test_invalid_section_rejected(self):
        a=draft()
        a["sections"][0]=None
        with self.assertRaisesRegex(ValueError,"Section schema"):
            g.validate(a,SOURCES,[])

    def test_invalid_citation_rejected(self):
        a=draft()
        a["sources"]=["unknown"]
        with self.assertRaisesRegex(ValueError,"Citation IDs"):
            g.validate(a,SOURCES,[])

    def test_xml_control_character_rejected(self):
        a=draft()
        a["sections"][0]["text"]+="\0"
        with self.assertRaisesRegex(ValueError,"Section schema"):
            g.validate(a,SOURCES,[])

if __name__ == "__main__":
    unittest.main()
