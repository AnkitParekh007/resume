import json
import os
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch
from blog_provider import complete, ProviderRateLimit, retry_delay

class TransportTests(unittest.TestCase):
    def run_fake(self, status=200, obj=None, finish="stop", headers=""):
        def fake(args, **kw):
            self.assertNotIn("secret-key", " ".join(args))
            self.assertIn("secret-key", kw["input"])
            self.assertNotIn("BLOG_API_KEY", kw["env"])
            self.assertNotIn("--location", args)
            self.assertEqual(args[:2], ["curl", "-q"])
            Path(args[args.index("--dump-header") + 1]).write_text(headers)
            path = Path(args[args.index("--output") + 1])
            path.write_text(json.dumps(obj if obj is not None else {"choices":[{"finish_reason":finish,"message":{"content":"OK"}}]}))
            return subprocess.CompletedProcess(args, 0, str(status), "")
        return fake
    def test_success(self):
        with patch.dict(os.environ, {"BLOG_API_KEY":"secret-key"}), patch("blog_provider.subprocess.run", side_effect=self.run_fake()):
            self.assertEqual(complete("https://api.groq.com/openai/v1","secret-key",{"model":"x"}), "OK")
    def test_forbidden_is_redacted(self):
        with patch("blog_provider.subprocess.run", side_effect=self.run_fake(403, {"error":{"code":"secret-key"}})):
            with self.assertRaisesRegex(RuntimeError, "^Provider HTTP 403; code=unclassified$"):
                complete("https://api.groq.com/openai/v1","secret-key",{})
    def test_truncated_completion(self):
        with patch("blog_provider.subprocess.run", side_effect=self.run_fake(finish="length")):
            with self.assertRaisesRegex(RuntimeError,"incomplete"):
                complete("https://api.groq.com/openai/v1","secret-key",{})
    def test_reject_http_and_header_injection(self):
        for base,key in [("http://example.com","secret-key"),("https://example.com","bad\nkey")]:
            with self.assertRaises(ValueError):
                complete(base,key,{})
    def test_transport_failure(self):
        with patch("blog_provider.subprocess.run", return_value=subprocess.CompletedProcess([],28,"000","secret-key")):
            with self.assertRaisesRegex(RuntimeError,"^Provider transport failed; curl exit 28$"):
                complete("https://api.groq.com/openai/v1","secret-key",{})
    def test_rate_limit_header(self):
        with patch("blog_provider.subprocess.run", side_effect=self.run_fake(429, {"error":{"code":"rate_limit_exceeded"}}, headers="HTTP/2 429\r\nRetry-After: 12\r\n")):
            with self.assertRaises(ProviderRateLimit) as exc:
                complete("https://api.groq.com/openai/v1","secret-key",{})
            self.assertEqual(exc.exception.retry_after,12)
    def test_retry_delay_rejects_non_numeric_header(self):
        self.assertIsNone(retry_delay("Retry-After: secret-key\r\n"))
        self.assertEqual(retry_delay("Retry-After: 1.5\r\n"),2)
if __name__ == "__main__":
    unittest.main()
