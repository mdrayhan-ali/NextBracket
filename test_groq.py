import requests
import json
import os
key = os.environ.get("GROQ_API_KEY")
if not key:
    raise RuntimeError("Set GROQ_API_KEY before running this script")
payload = {
    "model": "llama3-8b-8192",
    "messages": [
        {"role": "system", "content": "You are a helpful assistant. Output JSON."},
        {"role": "user", "content": "Generate 1 question"}
    ],
    "response_format": {"type": "json_object"}
}
resp = requests.post("https://api.groq.com/openai/v1/chat/completions", headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"}, json=payload)
print(resp.status_code)
print(resp.text)
