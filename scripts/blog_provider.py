"""Bounded HTTPS completion transport; authorization is never passed in argv."""
import json
import math
import os
import re
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

class ProviderRateLimit(RuntimeError):
    def __init__(self, retry_after=None):
        self.retry_after = retry_after
        super().__init__("Provider HTTP 429; rate limit exceeded" +
                         (f"; retry_after={retry_after}s" if retry_after is not None else ""))

def retry_delay(headers):
    # Only numeric Retry-After is used. Never log arbitrary provider headers.
    values = re.findall(r"^retry-after:[ \t]*([0-9]{1,8}(?:\.[0-9]{1,3})?)[ \t]*\r?$", headers,
                        flags=re.I | re.M)
    return math.ceil(float(values[-1])) if values else None

# Token usage of every response the provider returned this process, for the run summary.
USAGE = []

def record_usage(obj):
    usage = obj.get("usage") if isinstance(obj, dict) else None
    def tokens(name):
        value = usage.get(name) if isinstance(usage, dict) else None
        return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else 0
    USAGE.append({"prompt": tokens("prompt_tokens"), "completion": tokens("completion_tokens")})

def usage_report():
    prompt = sum(u["prompt"] for u in USAGE)
    completion = sum(u["completion"] for u in USAGE)
    return (f"{len(USAGE)} model response(s): {prompt:,} prompt + {completion:,} completion "
            f"= {prompt + completion:,} tokens")

def complete(base, key, payload):
    base = base.strip().rstrip("/")
    key = key.strip()
    url = urlsplit(base)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.query or url.fragment:
        raise ValueError("Invalid HTTPS provider endpoint")
    if not re.fullmatch(r"[A-Za-z0-9._~+/=-]+", key):
        raise ValueError("Invalid provider credential format")
    body = json.dumps(payload, ensure_ascii=True).encode()
    if len(body) > 40000:
        raise ValueError("Input budget exceeded")
    with tempfile.TemporaryDirectory(prefix="blog-provider-") as directory:
        request = Path(directory) / "request.json"
        response = Path(directory) / "response.json"
        response_headers = Path(directory) / "headers.txt"
        request.write_bytes(body)
        config = 'header = "Authorization: Bearer ' + key + '"\n'
        # Disable user curl config, redirects, and non-HTTPS protocols.
        args = ["curl", "-q", "--config", "-", "--silent", "--show-error",
                "--proto", "=https", "--connect-timeout", "20", "--max-time", "120",
                "--max-filesize", "1048576", "--dump-header", str(response_headers), "--output", str(response),
                "--write-out", "%{http_code}", "--header", "Content-Type: application/json",
                "--data-binary", "@" + str(request), "--url", base + "/chat/completions"]
        child_env = {k: v for k, v in os.environ.items() if k not in ("BLOG_API_KEY", "GITHUB_TOKEN", "GH_TOKEN", "BLOG_PUBLISH_TOKEN")}
        try:
            result = subprocess.run(args, input=config, text=True, capture_output=True,
                                    timeout=125, env=child_env)
        except subprocess.TimeoutExpired:
            raise RuntimeError("Provider transport timed out") from None
        except OSError:
            raise RuntimeError("Provider transport could not start curl") from None
        if result.returncode or not re.fullmatch(r"\d{3}", result.stdout):
            raise RuntimeError("Provider transport failed; curl exit " + str(result.returncode))
        status = int(result.stdout)
        raw = response.read_bytes() if response.exists() else b""
        if len(raw) > 1048576:
            raise RuntimeError("Provider response too large")
        if status == 429:
            headers = response_headers.read_text(errors="replace")[:65536] if response_headers.exists() else ""
            raise ProviderRateLimit(retry_delay(headers)) from None
        if status != 200:
            known = {"model_permission_blocked_org", "model_permission_blocked_project",
                     "model_terms_required", "invalid_api_key", "model_not_found",
                     "model_decommissioned", "rate_limit_exceeded"}
            try:
                code = json.loads(raw).get("error", {}).get("code")
            except (ValueError, AttributeError, TypeError):
                code = None
            safe = code if isinstance(code, str) and code in known else "unclassified"
            raise RuntimeError(f"Provider HTTP {status}; code={safe}") from None
        try:
            obj = json.loads(raw)
            # Counted before the completeness check: a truncated response still used tokens.
            record_usage(obj)
            choice = obj["choices"][0]
            if choice["finish_reason"] != "stop":
                raise RuntimeError("Provider completion incomplete")
            content = choice["message"]["content"]
            if not isinstance(content, str) or not content.strip():
                raise ValueError("Empty content")
        except (ValueError, TypeError, KeyError, IndexError):
            raise RuntimeError("Invalid provider completion") from None
        return content
