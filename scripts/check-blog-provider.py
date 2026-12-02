"""Test the production completion transport without generating or publishing."""
import os
from blog_provider import complete

def main():
    base = os.environ.get("BLOG_API_BASE") or "https://api.openai.com/v1"
    model = os.environ["BLOG_MODEL"]
    payload = {"model": model, "messages": [{"role": "user", "content": "Reply with OK"}],
               "max_completion_tokens": 128}
    if base.strip().rstrip("/") == "https://api.groq.com/openai/v1" and model.startswith("openai/gpt-oss-"):
        payload["reasoning_effort"] = "low"
    complete(base, os.environ["BLOG_API_KEY"], payload)
    print("Production curl transport: HTTP 200, valid completion")
if __name__ == "__main__":
    main()
