"""Low-cost connectivity and structured-response check of every configured provider."""
import json
from blog_provider import providers, build_payload, complete

SCHEMA = {"type": "object", "properties": {"ok": {"type": "boolean"}},
          "required": ["ok"], "additionalProperties": False}

def main():
    messages = [{"role": "user", "content": 'Return JSON {"ok":true}.'}]
    working = 0
    for provider in providers():
        try:
            payload = build_payload(provider, messages, 128, "connectivity_probe", SCHEMA)
            result = json.loads(complete(provider["base"], provider["key"], payload))
            if not isinstance(result, dict) or result.get("ok") is not True:
                raise RuntimeError("structured-response probe failed")
            working += 1
            print(provider["name"] + ": HTTP 200, valid structured completion")
        except (RuntimeError, ValueError) as exc:
            print("::warning::" + provider["name"] + ": " + str(exc))
    if not working:
        raise SystemExit("No provider passed the connectivity probe")

if __name__ == "__main__":
    main()
