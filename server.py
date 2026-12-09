import json
import os
import smtplib
import urllib.error
import urllib.request
from email.message import EmailMessage
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
GEMINI_MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemma-4-26b-a4b-it"]
CONTACT_RECIPIENT = "gambheergowdart@gmail.com"


def load_env_file():
    env_path = ROOT_DIR / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        os.environ.setdefault(key.strip(), val.strip().strip('"').strip("'"))


load_env_file()


class PortalHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path == "/api/config":
            self._send_json(200, {
                "razorpayKeyId": os.environ.get("RAZORPAY_KEY_ID", "").strip(),
            })
            return
        super().do_GET()

    def _send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def _handle_contact(self):
        try:
            data = self._read_json_body()
        except Exception:
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        name = str(data.get("name", "")).strip()
        email = str(data.get("email", "")).strip()
        topic = str(data.get("topic", "General")).strip()
        message = str(data.get("message", "")).strip()

        if not name or not email or not message:
            self._send_json(400, {"error": "Name, email, and message are required"})
            return

        smtp_user = os.environ.get("SMTP_USER", "").strip()
        smtp_pass = os.environ.get("SMTP_PASS", "").strip()
        if smtp_user and smtp_pass:
            try:
                msg = EmailMessage()
                msg["Subject"] = f"[NammaLocal Contact] {topic} - {name}"
                msg["From"] = smtp_user
                msg["To"] = CONTACT_RECIPIENT
                msg["Reply-To"] = email
                msg.set_content(f"From: {name} <{email}>\nTopic: {topic}\n\n{message}")
                with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=20) as smtp:
                    smtp.login(smtp_user, smtp_pass)
                    smtp.send_message(msg)
                self._send_json(200, {"ok": True, "method": "smtp"})
                return
            except Exception as err:
                self._send_json(502, {"error": f"SMTP error: {err}"})
                return

        payload = json.dumps({
            "name": name,
            "email": email,
            "_replyto": email,
            "_subject": f"[NammaLocal Contact] {topic} - {name}",
            "topic": topic,
            "message": message,
        }).encode("utf-8")

        req = urllib.request.Request(
            f"https://formsubmit.co/ajax/{CONTACT_RECIPIENT}",
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json",
                "Origin": "http://localhost:8000",
                "Referer": "http://localhost:8000/contact.html",
                "User-Agent": "NammaLocal-Portal/1.0",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                res = json.loads(resp.read().decode("utf-8"))
            self._send_json(200, {"ok": True, "method": "formsubmit", "detail": res})
        except urllib.error.HTTPError as err:
            err_body = err.read().decode("utf-8", errors="ignore")[:200]
            self._send_json(err.code, {"error": err_body or str(err)})
        except Exception as err:
            self._send_json(502, {"error": str(err)})

    def do_POST(self):
        if self.path == "/api/contact":
            self._handle_contact()
            return
        if self.path != "/api/ai":
            self._send_json(404, {"error": "Not found"})
            return

        api_key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not api_key:
            self._send_json(503, {"error": "GEMINI_API_KEY is not configured on the server"})
            return

        try:
            data = self._read_json_body()
        except Exception:
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        prompt = str(data.get("prompt", "")).strip()
        if not prompt:
            self._send_json(400, {"error": "prompt is required"})
            return

        req_body = json.dumps({
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.4, "maxOutputTokens": 512},
        }).encode("utf-8")

        last_code = 502
        last_err = "Unknown error"
        for model in GEMINI_MODELS:
            endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            req = urllib.request.Request(
                endpoint,
                data=req_body,
                method="POST",
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": api_key,
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=25) as resp:
                    result = json.loads(resp.read().decode("utf-8"))
                text = (
                    result.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                    .strip()
                )
                if text:
                    self._send_json(200, {"text": text, "model": model})
                    return
                last_code, last_err = 502, "Empty response from Gemini"
            except urllib.error.HTTPError as err:
                last_code = err.code
                last_err = err.read().decode("utf-8", errors="ignore")[:200] or str(err)
                if err.code not in (429, 503):
                    break
            except Exception as err:
                last_code, last_err = 502, str(err)

        self._send_json(last_code, {"error": last_err})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("0.0.0.0", port), PortalHandler)
    print(f"Serving NammaLocal + /api/ai on http://localhost:{port}")
    server.serve_forever()
