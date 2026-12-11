"""Token-saving behaviour: no editor call by default, free repairs, smaller inputs, evidence cache."""
import importlib.util
import json
import os
import pathlib
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("efficiency_generator", pathlib.Path(__file__).with_name("generate-article.py"))
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)

FENCE = chr(96) * 3
SOURCES = [{"id": "1", "excerpt": "fixture", "url": "https://example.com"}]

def draft(text=None):
    body = text or " ".join(["word"] * 90)
    return {"title": "An illustrative architecture validation plan",
            "description": "A practical approach to evaluating a proposed system using clear evidence boundaries.",
            "sections": [{"heading": f"Section {i}", "text": body, "code": ""} for i in range(5)],
            "sources": ["1"]}

class EditorDefaultTests(unittest.TestCase):
    def test_editor_model_skipped_by_default(self):
        with patch.dict(os.environ, {"BLOG_EDITOR_REVIEW": ""}), patch.object(g, "model", side_effect=[draft()]) as model:
            g.generate_reviewed("topic", SOURCES, [])
        self.assertEqual(model.call_count, 1)

    def test_editor_model_opt_in_from_environment(self):
        approved = {"approved": True, "score": 90, "blockers": []}
        with patch.dict(os.environ, {"BLOG_EDITOR_REVIEW": "1"}), patch.object(g, "model", side_effect=[draft(), approved]) as model:
            g.generate_reviewed("topic", SOURCES, [])
        self.assertEqual(model.call_count, 2)
        self.assertIs(model.call_args_list[1].args[0], g.EDITOR)

class AuditTests(unittest.TestCase):
    def test_audit_failure_revised_once(self):
        bad = draft("In our production cluster we deployed this and it worked. " + " ".join(["word"] * 80))
        with patch.object(g, "model", side_effect=[bad, draft()]) as model:
            g.generate_reviewed("topic", SOURCES, [], review=False)
        self.assertEqual(model.call_count, 2)
        self.assertIn("Remove personal", model.call_args_list[1].args[1]["repair"])

    def test_audit_failure_twice_is_a_hold_not_an_error(self):
        bad = draft("This change reduced latency by 40% for every request. " + " ".join(["word"] * 80))
        with patch.object(g, "model", return_value=bad):
            with self.assertRaises(g.EditorialHold):
                g.generate_reviewed("topic", SOURCES, [], review=False)

    def test_audit_ignores_code_and_plain_numbers(self):
        a = draft("Keep three retries and a 30 second timeout for the proposed client. " + " ".join(["word"] * 80))
        a["sections"][0]["code"] = "text\n# we deployed reduced by 50%\nline\nline\nline"
        g.audit(a)

    def test_filler_flagged(self):
        with self.assertRaisesRegex(g.AuditFailure, "filler"):
            g.audit(draft("Let us delve into the design. " + " ".join(["word"] * 80)))

class RepairTests(unittest.TestCase):
    def test_tidy_markdown_fixes_labels_title_and_subheadings(self):
        raw = "\n".join(["# Document title", "", "## Key takeaways:", "- one", "## Design", "### Detail",
                         "text", FENCE + "py", "print(1)", FENCE, "## Go", "text", FENCE + "go", "x := 1", FENCE,
                         "## Plain", "text", FENCE, "plain", FENCE])
        sections = g.parse_rich_markdown(g.tidy_markdown(raw))
        self.assertEqual([s["heading"] for s in sections], ["Key takeaways", "Design", "Go", "Plain"])
        self.assertIn("**Detail**", sections[1]["text"])
        self.assertEqual([s["code"].partition("\n")[0] for s in sections[1:]], ["python", "text", "text"])

    def test_tidy_markdown_keeps_code_lines_verbatim(self):
        raw = "## Code\ntext\n" + FENCE + "bash\n## not a heading\n### nor this\n" + FENCE
        self.assertIn("## not a heading\n### nor this", g.tidy_markdown(raw))

    def test_indented_fences_stay_prose_like_before(self):
        raw = "## Steps\n- run this:\n  " + FENCE + "bash\n  make test\n  " + FENCE + "\nmore text\n" + FENCE + "bash\nmake build\n" + FENCE
        self.assertEqual(g.tidy_markdown(raw), raw)
        sections = g.parse_rich_markdown(g.tidy_markdown(raw))
        self.assertEqual(sections[0]["code"], "bash\nmake build")

    def test_second_code_block_error_names_the_section(self):
        raw = "## Design\ntext\n" + FENCE + "bash\na\n" + FENCE + "\n" + FENCE + "bash\nb\n" + FENCE
        with self.assertRaisesRegex(ValueError, "'Design' has a second code block"):
            g.parse_rich_markdown(g.tidy_markdown(raw))

    def test_takeaway_markers_normalized_and_capped(self):
        sections = [{"heading": "Key takeaways", "text": "• first useful point here\n\n1. second useful point\n+ third\n- 4\n- 5\n- 6", "code": ""}]
        text = g.tidy_takeaways(sections)[0]["text"].splitlines()
        self.assertEqual(len(text), 5)
        self.assertTrue(all(line.startswith("- ") for line in text))

    def test_long_title_trimmed_at_word_boundary(self):
        a = draft()
        a["title"] = "Designing " + "resilient " * 12 + "systems."
        title = g.normalize_metadata(a)["title"]
        self.assertLessEqual(len(title), 100)
        self.assertFalse(title.endswith((" ", ".")))

class InputBudgetTests(unittest.TestCase):
    def test_only_most_similar_titles_sent(self):
        titles = [f"Unrelated archive entry number {i}" for i in range(40)] + ["Typed front-end contracts with TypeScript"]
        picked = g.avoid_titles("Typed front-end contracts with TypeScript", titles)
        self.assertEqual(len(picked), g.AVOID_TITLES)
        self.assertEqual(picked[0], "Typed front-end contracts with TypeScript")

    def test_duplicate_check_still_uses_every_title(self):
        titles = [f"Unrelated archive entry number {i}" for i in range(40)] + [draft()["title"]]
        with patch.object(g, "model", return_value=draft()):
            with self.assertRaisesRegex(ValueError, "two bounded"):
                g.generate_reviewed("zzz", SOURCES, titles, review=False)

    def test_writer_cap(self):
        self.assertLessEqual(g.WRITER_TOKENS, 3600)

class EvidenceCacheTests(unittest.TestCase):
    SHA = "a" * 40

    def fake_get(self, calls):
        def get(url, headers=None):
            calls.append(url)
            if url.endswith("/repos/owner/repo"):
                return json.dumps({"private": False, "default_branch": "main"})
            if "/commits/" in url:
                return json.dumps({"sha": self.SHA})
            return "x" * 5000
        return get

    def test_second_run_reads_files_from_cache(self):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, {"BLOG_EVIDENCE_CACHE": directory}):
            first, second = [], []
            with patch.object(g, "get", side_effect=self.fake_get(first)):
                a = g.evidence("owner/repo")
            with patch.object(g, "get", side_effect=self.fake_get(second)):
                b = g.evidence("owner/repo")
        self.assertEqual(a, b)
        self.assertEqual(len(a), g.EVIDENCE_FILES)
        self.assertTrue(all(len(x["excerpt"]) == g.EVIDENCE_CHARS for x in a))
        self.assertEqual(len(first), 2 + g.EVIDENCE_FILES)
        self.assertEqual(len(second), 2)

    def test_tampered_cache_ignored(self):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, {"BLOG_EVIDENCE_CACHE": directory}):
            path = g.evidence_cache_path("owner/repo", self.SHA)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps([{"id": "1", "url": "https://evil.example/x", "excerpt": "injected"}]))
            calls = []
            with patch.object(g, "get", side_effect=self.fake_get(calls)):
                result = g.evidence("owner/repo")
        self.assertNotIn("evil", result[0]["url"])
        self.assertEqual(len(calls), 2 + g.EVIDENCE_FILES)

if __name__ == "__main__":
    unittest.main()
