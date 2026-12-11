"""Bounded HTTPS completion transport and free-first provider chain; authorization is never passed in argv."""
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
        child_env = {k: v for k, v in os.environ.items() if k not in ("BLOG_API_KEY", "GITHUB_TOKEN", "GITHUB_MODELS_TOKEN", "GH_TOKEN", "BLOG_PUBLISH_TOKEN")}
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
            choice = obj["choices"][0]
            if choice["finish_reason"] != "stop":
                raise RuntimeError("Provider completion incomplete")
            content = choice["message"]["content"]
            if not isinstance(content, str) or not content.strip():
                raise ValueError("Empty content")
        except (ValueError, TypeError, KeyError, IndexError):
            raise RuntimeError("Invalid provider completion") from None
        return content

# GitHub Models is free for public repositories and is called with the workflow's own token
# (permission models: read), so it comes first. The configured OpenAI-compatible provider
# (BLOG_API_BASE/BLOG_API_KEY/BLOG_MODEL, for example a Groq free-tier key) is the fallback.
GITHUB_MODELS = "https://models.github.ai/inference"
GITHUB_MODEL = "openai/gpt-4.1"
GPT_OSS = ("openai/gpt-oss-120b", "openai/gpt-oss-20b")

def providers(env=None):
    env = os.environ if env is None else env
    chain = []
    token = env.get("GITHUB_MODELS_TOKEN", "").strip()
    if token:
        chain.append({"name": "github-models", "base": GITHUB_MODELS, "key": token,
                      "model": (env.get("BLOG_GH_MODEL") or GITHUB_MODEL).strip()})
    key, model = env.get("BLOG_API_KEY", "").strip(), env.get("BLOG_MODEL", "").strip()
    if key and model:
        chain.append({"name": "secondary", "key": key, "model": model,
                      "base": (env.get("BLOG_API_BASE") or "https://api.openai.com/v1").strip().rstrip("/")})
    if not chain:
        raise ValueError("No model provider configured: grant models: read and set GITHUB_MODELS_TOKEN, "
                         "or set BLOG_API_KEY and BLOG_MODEL")
    return chain

def build_payload(provider, messages, cap, schema_name, schema):
    payload = {"model": provider["model"], "messages": messages, "max_tokens": cap,
               "temperature": 0.2, "response_format": {"type": "json_object"}}
    if urlsplit(provider["base"]).hostname == "api.groq.com" and provider["model"] in GPT_OSS:
        payload["max_completion_tokens"] = payload.pop("max_tokens")
        payload["reasoning_effort"] = "low"
        payload["response_format"] = {"type": "json_schema", "json_schema": {
            "name": schema_name, "strict": True, "schema": schema}}
    return payload

def complete_any(chain, messages, cap, schema_name, schema):
    """Ask each provider in order; move on only when the provider itself fails or is rate limited.

    Returns (provider name, content). A bad draft is not a provider failure: it goes back to the
    caller's validation and repair loop. When every provider failed and one was rate limited, that
    rate limit is raised so the caller can honour Retry-After.
    """
    limited = None
    failures = []
    for provider in chain:
        try:
            payload = build_payload(provider, messages, cap, schema_name, schema)
            return provider["name"], complete(provider["base"], provider["key"], payload)
        except ProviderRateLimit as exc:
            limited = limited or exc
            failures.append(provider["name"] + ": rate limited")
        except RuntimeError as exc:
            failures.append(provider["name"] + ": " + str(exc))
        print("Provider " + failures[-1], flush=True)
    if limited is not None:
        raise limited
    raise RuntimeError("All providers failed (" + "; ".join(failures) + ")")
