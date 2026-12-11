"""Low-cost connectivity and structured-response check using production transport."""
import json
import os
from urllib.parse import urlsplit
from blog_provider import complete

def main():
    base = (os.environ.get("BLOG_API_BASE") or "https://api.openai.com/v1").strip().rstrip("/")
    model = os.environ["BLOG_MODEL"].strip()
    payload = {"model": model, "messages": [{"role": "user", "content": 'Return JSON {"ok":true}.'}],
               "max_tokens": 128, "response_format": {"type": "json_object"}}
    if urlsplit(base).hostname == "api.groq.com" and model in ("openai/gpt-oss-120b", "openai/gpt-oss-20b"):
        payload["max_completion_tokens"] = payload.pop("max_tokens")
        payload["reasoning_effort"] = "low"
        payload["response_format"] = {"type": "json_schema", "json_schema": {
            "name": "connectivity_probe", "strict": True, "schema": {
                "type": "object", "properties": {"ok": {"type": "boolean"}},
                "required": ["ok"], "additionalProperties": False}}}
    result = json.loads(complete(base, os.environ["BLOG_API_KEY"], payload))
    if not isinstance(result, dict) or set(result) != {"ok"} or result["ok"] is not True:
        raise RuntimeError("Provider structured-response probe failed")
    print("Production curl transport: HTTP 200, valid structured completion")

if __name__ == "__main__":
    main()
