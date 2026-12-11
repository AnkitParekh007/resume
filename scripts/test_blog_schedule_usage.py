import json
import re
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch
import blog_provider as bp
from blog_schedule import CRONS

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = (ROOT / ".github/workflows/generate-article.yml").read_text()

class ScheduleWorkflowTests(unittest.TestCase):
    def test_workflow_crons_match_slots(self):
        self.assertEqual(tuple(re.findall(r"- cron: '([^']+)'", WORKFLOW)), CRONS)
        self.assertIn('-ge 2 ]', WORKFLOW)

    def test_pagefind_cache_key_tracks_version(self):
        version = re.search(r'PAGEFIND_VERSION = "([^"]+)"', (ROOT / "scripts/verify-blog-candidate.py").read_text()).group(1)
        self.assertIn("key: npm-pagefind-" + version + "-", WORKFLOW)

class UsageTests(unittest.TestCase):
    def setUp(self):
        bp.USAGE.clear()

    def fake(self, obj):
        def run(args, **kw):
            Path(args[args.index("--dump-header") + 1]).write_text("")
            Path(args[args.index("--output") + 1]).write_text(json.dumps(obj))
            return subprocess.CompletedProcess(args, 0, "200", "")
        return run

    def call(self, obj):
        with patch("blog_provider.subprocess.run", side_effect=self.fake(obj)):
            return bp.complete("https://api.groq.com/openai/v1", "fixture", {})

    def test_usage_summed_across_calls(self):
        for prompt, completion in ((1200, 2900), (1800, 2500)):
            self.call({"choices": [{"finish_reason": "stop", "message": {"content": "OK"}}],
                       "usage": {"prompt_tokens": prompt, "completion_tokens": completion}})
        self.assertEqual(bp.usage_report(), "2 model response(s): 3,000 prompt + 5,400 completion = 8,400 tokens")

    def test_truncated_response_still_counted(self):
        with self.assertRaisesRegex(RuntimeError, "incomplete"):
            self.call({"choices": [{"finish_reason": "length", "message": {"content": "x"}}],
                       "usage": {"prompt_tokens": 10, "completion_tokens": 3600}})
        self.assertEqual(bp.USAGE, [{"prompt": 10, "completion": 3600}])

    def test_missing_or_bad_usage_counts_zero(self):
        for usage in (None, {"prompt_tokens": "9", "completion_tokens": -1}, {"prompt_tokens": True}):
            bp.record_usage({"usage": usage} if usage is not None else {})
        self.assertEqual(bp.usage_report(), "3 model response(s): 0 prompt + 0 completion = 0 tokens")

class MainReportsUsageTests(unittest.TestCase):
    def test_failure_still_writes_summary(self):
        import importlib.util, os, tempfile
        spec = importlib.util.spec_from_file_location("gen_usage", Path(__file__).with_name("generate-article.py"))
        g = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(g)
        bp.USAGE[:] = [{"prompt": 5, "completion": 7}]
        with tempfile.TemporaryDirectory() as d:
            summary = Path(d) / "summary.md"
            env = {"BLOG_DAY": "2030-01-01", "BLOG_SLOT": "2", "GITHUB_STEP_SUMMARY": str(summary)}
            with patch.dict(os.environ, env), patch.object(g, "evidence", return_value=[]), \
                 patch.object(g, "generate_reviewed", side_effect=RuntimeError("Provider HTTP 500; code=unclassified")):
                with self.assertRaises(RuntimeError):
                    g.main()
            self.assertIn("1 model response(s): 5 prompt + 7 completion = 12 tokens", summary.read_text())
        bp.USAGE.clear()
