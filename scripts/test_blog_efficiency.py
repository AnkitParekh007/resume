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

    def test_several_code_blocks_in_one_section_render_in_order(self):
        block = lambda lang, word: FENCE + lang + "\n" + "\n".join(f"{word} {i}" for i in range(4)) + "\n" + FENCE
        raw = "## Design\ntext\n" + block("bash", "<run>") + "\nmiddle\n" + block("python", "step")
        section = g.parse_rich_markdown(g.tidy_markdown(raw))[0]
        self.assertEqual([b.partition("\n")[0] for b in g.code_blocks(section["code"])], ["bash", "python"])
        self.assertIn("middle", section["text"])
        html = "".join(g.render_code(b) for b in g.code_blocks(section["code"]))
        self.assertEqual(html.count('<figure class="article-code">'), 2)
        self.assertIn("&lt;run&gt;", html)
        self.assertNotIn("<run>", html)

    def test_two_blocks_in_one_section_satisfy_the_two_example_rule(self):
        block = lambda lang: FENCE + lang + "\n" + "\n".join(f"line {i}" for i in range(4)) + "\n" + FENCE
        codes = [b for s in g.parse_rich_markdown("## A\nt\n" + block("bash") + "\n" + block("json"))
                 for b in g.code_blocks(s["code"])]
        self.assertEqual(len(codes), 2)

    def test_too_many_code_blocks_names_the_section(self):
        raw = "## Design\ntext\n" + "\n".join(FENCE + "bash\na\n" + FENCE for _ in range(4))
        with self.assertRaisesRegex(ValueError, "'Design' has more than 3 code blocks"):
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

class WordCountTests(unittest.TestCase):
    def rich(self, words):
        take = {"heading": "Key takeaways", "text": "\n".join(["- a useful actionable point"] * 3), "code": ""}
        return [take] + [{"heading": f"Part {i}", "text": " ".join(["word"] * n), "code": ""} for i, n in enumerate(words)]

    def test_short_draft_feedback_names_each_section(self):
        with self.assertRaises(ValueError) as caught:
            g.validate_rich(self.rich([200, 50, 100, 60, 40]))
        message = str(caught.exception)
        self.assertIn("required 600-1500", message)
        self.assertIn("'Part 1' 50 words", message)
        self.assertIn("'Part 1' +120", message)
        self.assertNotIn("'Part 0' +", message)

    def test_600_words_passes_the_length_rule(self):
        with self.assertRaises(ValueError) as caught:
            g.validate_rich(self.rich([120] * 5))
        self.assertNotIn("prose words", str(caught.exception))

class CodeRuleTests(unittest.TestCase):
    def rich(self, codes):
        take = {"heading": "Key takeaways", "text": "\n".join(["- a useful actionable point"] * 3), "code": ""}
        body = [{"heading": f"Part {i}", "text": " ".join(["word"] * 130), "code": c} for i, c in enumerate(codes)]
        return [take] + body

    def block(self, lang, n):
        return lang + "\n" + "\n".join(f"line {i}" for i in range(n))

    def message(self, codes):
        with self.assertRaises(ValueError) as caught:
            g.validate_rich(self.rich(codes))
        return str(caught.exception)

    def test_extra_short_snippet_allowed(self):
        msg = self.message([self.block("bash", 5), self.block("json", 2), self.block("python", 6), "", ""])
        self.assertNotIn("code", msg.lower())

    def test_missing_second_example_lists_what_was_found(self):
        msg = self.message([self.block("bash", 5), self.block("json", 2), "", "", ""])
        self.assertIn("Found: 'Part 0' bash 5 lines; 'Part 1' json 2 lines", msg)

    def test_overlong_block_named(self):
        msg = self.message([self.block("bash", 35), self.block("json", 5), "", "", ""])
        self.assertIn("'Part 0' bash 35 lines", msg)

class AllProblemsTests(unittest.TestCase):
    def test_every_broken_rule_reported_together(self):
        take = {"heading": "Key takeaways", "text": "- a useful actionable point", "code": ""}
        body = [{"heading": f"Part {i}", "text": " ".join(["word"] * 50), "code": ""} for i in range(5)]
        with self.assertRaises(ValueError) as caught:
            g.validate_rich([take] + body)
        message = str(caught.exception)
        for fragment in ("three to five", "prose words", "two substantive", "comparison table", "Validation"):
            self.assertIn(fragment, message)
        for optional in ("diagram", "tip:", "checklist"):
            self.assertNotIn(optional, message.lower())

    def test_ascii_arrows_accepted_for_diagram(self):
        sections = [{"heading": "A", "text": "> Diagram: Ingest API -> Queue worker => Report store", "code": ""}]
        self.assertEqual(g.flow_labels(sections), ["Ingest API", "Queue worker", "Report store"])

class RevisionTests(unittest.TestCase):
    def test_retry_edits_the_previous_draft(self):
        short = draft(" ".join(["word"] * 20))
        short["sections"][1]["code"] = "bash" + chr(10) + "make test"
        with patch.object(g, "model", side_effect=[short, draft()]) as model:
            g.generate_reviewed("topic", SOURCES, [], review=False)
        sent = model.call_args_list[1].args[1]
        self.assertIn("prose words", sent["repair"])
        self.assertEqual(sent["previous_draft"]["title"], short["title"])
        self.assertIn("## Section 1", sent["previous_draft"]["markdown"])
        self.assertIn(FENCE + "bash" + chr(10) + "make test" + chr(10) + FENCE, sent["previous_draft"]["markdown"])

    def test_unparsed_draft_sends_no_previous(self):
        with patch.object(g, "model", side_effect=[{"article": 1}, draft()]) as model:
            g.generate_reviewed("topic", SOURCES, [], review=False)
        self.assertNotIn("previous_draft", model.call_args_list[1].args[1])

    def test_markdown_round_trip(self):
        raw = "## Key takeaways" + chr(10) + "- one useful point here" + chr(10) + chr(10) + "## Design" + chr(10) + "text" + chr(10) + chr(10) + FENCE + "bash" + chr(10) + "a" + chr(10) + FENCE + chr(10) + chr(10) + FENCE + "json" + chr(10) + "{}" + chr(10) + FENCE
        sections = g.parse_rich_markdown(raw)
        self.assertEqual(g.parse_rich_markdown(g.to_markdown(sections)), sections)

    def test_thirty_line_block_allowed(self):
        take = {"heading": "Key takeaways", "text": chr(10).join(["- a useful actionable point"] * 3), "code": ""}
        block = "yaml" + chr(10) + chr(10).join(f"k{i}: v" for i in range(30))
        body = [{"heading": f"Part {i}", "text": " ".join(["word"] * 130), "code": block if i < 2 else ""} for i in range(5)]
        with self.assertRaises(ValueError) as caught:
            g.validate_rich([take] + body)
        self.assertNotIn("code block", str(caught.exception))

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
