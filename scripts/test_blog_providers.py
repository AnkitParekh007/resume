import os
import unittest
from unittest.mock import patch
import blog_provider as bp
from blog_provider import providers, complete_any, build_payload, ProviderRateLimit

MSG = [{"role": "user", "content": "x"}]
SCHEMA = {"type": "object"}
BOTH = {"GITHUB_MODELS_TOKEN": "ghs_fixture", "BLOG_API_KEY": "fixture",
        "BLOG_MODEL": "openai/gpt-oss-120b", "BLOG_API_BASE": "https://api.groq.com/openai/v1"}

class ChainTests(unittest.TestCase):
    def test_github_models_first(self):
        chain = providers(BOTH)
        self.assertEqual([p["name"] for p in chain], ["github-models", "secondary"])
        self.assertEqual(chain[0]["base"], "https://models.github.ai/inference")
        self.assertEqual(chain[0]["model"], "openai/gpt-4.1")
        self.assertEqual(providers(dict(BOTH, BLOG_GH_MODEL="openai/gpt-4.1-mini"))[0]["model"], "openai/gpt-4.1-mini")

    def test_paid_key_optional(self):
        self.assertEqual([p["name"] for p in providers({"GITHUB_MODELS_TOKEN": "ghs_fixture"})], ["github-models"])
        self.assertEqual([p["name"] for p in providers({"BLOG_API_KEY": "k", "BLOG_MODEL": "m"})], ["secondary"])
        with self.assertRaisesRegex(ValueError, "No model provider"):
            providers({})

    def test_primary_success_skips_fallback(self):
        with patch.object(bp, "complete", return_value="{}") as complete:
            self.assertEqual(complete_any(providers(BOTH), MSG, 100, "n", SCHEMA), ("github-models", "{}"))
        self.assertEqual(complete.call_count, 1)
        self.assertEqual(complete.call_args.args[1], "ghs_fixture")
        self.assertEqual(complete.call_args.args[2]["max_tokens"], 100)

    def test_rate_limit_and_errors_fall_back(self):
        for failure in (ProviderRateLimit(86400), RuntimeError("Provider HTTP 503; code=unclassified")):
            with patch.object(bp, "complete", side_effect=[failure, "{}"]) as complete:
                self.assertEqual(complete_any(providers(BOTH), MSG, 100, "n", SCHEMA), ("secondary", "{}"))
            groq = complete.call_args.args[2]
            self.assertEqual(groq["max_completion_tokens"], 100)
            self.assertTrue(groq["response_format"]["json_schema"]["strict"])

    def test_all_rate_limited_raises_rate_limit(self):
        with patch.object(bp, "complete", side_effect=[ProviderRateLimit(None), ProviderRateLimit(5)]):
            with self.assertRaises(ProviderRateLimit) as caught:
                complete_any(providers(BOTH), MSG, 100, "n", SCHEMA)
        self.assertIsNone(caught.exception.retry_after)

    def test_all_failed_names_each_provider(self):
        with patch.object(bp, "complete", side_effect=[RuntimeError("Provider HTTP 401; code=unclassified"),
                                                       RuntimeError("Provider transport timed out")]):
            with self.assertRaisesRegex(RuntimeError, "github-models: Provider HTTP 401.*secondary: Provider transport"):
                complete_any(providers(BOTH), MSG, 100, "n", SCHEMA)

    def test_bad_request_shape_is_not_swallowed(self):
        with patch.object(bp, "complete", side_effect=ValueError("Input budget exceeded")):
            with self.assertRaises(ValueError):
                complete_any(providers(BOTH), MSG, 100, "n", SCHEMA)

    def test_models_token_kept_out_of_curl_env(self):
        seen = {}
        def fake(args, **kw):
            seen.update(kw["env"])
            raise OSError
        with patch.dict(os.environ, {"GITHUB_MODELS_TOKEN": "ghs_fixture"}), patch("blog_provider.subprocess.run", side_effect=fake):
            with self.assertRaises(RuntimeError):
                bp.complete("https://models.github.ai/inference", "ghs_fixture", {})
        self.assertNotIn("GITHUB_MODELS_TOKEN", seen)

if __name__ == "__main__":
    unittest.main()
