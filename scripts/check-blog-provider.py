"""Compare minimal Groq request over curl and Python without exposing secrets."""
import json
import os
import subprocess
import urllib.request
import urllib.error

def main():
    base = os.environ.get("BLOG_API_BASE", "").strip().rstrip("/")
    model = os.environ.get("BLOG_MODEL", "").strip()
    key = os.environ.get("BLOG_API_KEY", "").strip()
    if base != "https://api.groq.com/openai/v1" or model != "openai/gpt-oss-120b":
        raise SystemExit("Configured endpoint/model differs from locally verified Groq settings.")
    if not key.startswith("gsk_") or any(c in key for c in '\r\n"\\'):
        raise SystemExit("Groq secret has unexpected format.")
    payload = json.dumps({"model":model,"messages":[{"role":"user","content":"Reply with OK"}],"max_completion_tokens":128,"reasoning_effort":"low"})
    url = base + "/chat/completions"
    # Feed authorization via stdin, not argv. Never print response content.
    config = 'header = "Authorization: Bearer ' + key + '"\n'
    result = subprocess.run(["curl","--config","-","--silent","--show-error","--max-time","30","--output","/dev/null","--write-out","%{http_code}","--header","Content-Type: application/json","--data",payload,url],input=config,text=True,capture_output=True,timeout=35)
    status = result.stdout if result.stdout.isdigit() else "transport error"
    print("Groq curl probe:", status, flush=True)
    req = urllib.request.Request(url,data=payload.encode(),headers={"Authorization":"Bearer "+key,"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=30) as response:
            py_status = response.status
    except urllib.error.HTTPError as exc:
        py_status = exc.code
        # Only report content type classification to distinguish intermediary HTML from JSON errors.
        print("Python error response format:", "json" if "json" in exc.headers.get("Content-Type","").lower() else "non-json",flush=True)
    print("Groq Python probe:",py_status,flush=True)
    if status != "200" or py_status != 200:
        raise SystemExit("Connectivity probe failed; compare statuses before generating articles.")
if __name__ == "__main__":
    main()
