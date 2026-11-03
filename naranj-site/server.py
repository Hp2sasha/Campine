#!/usr/bin/env python3
"""
باغ نارنج — سرور دمو
=====================
یک سرور کوچک و بدون وابستگی برای اجرای سایت با قابلیت‌های واقعی:

  • سرو کردن فایل‌های استاتیک سایت
  • API رزرو میز:  POST /api/reservations   (ثبت)  ·  GET (فهرست پنل)
  • API رزومه:     POST /api/resumes        (آپلود PDF/Word)
  • پنل رزروها:    GET  /api/stats
  • اطلاعات در پوشهٔ data/ ذخیره می‌شود (JSON + فایل‌های رزومه)

اجرا:
    python3 server.py                 # http://localhost:4173
    PORT=8080 python3 server.py

توجه: این سرور برای نمایش و توسعه است؛ برای محیط واقعی از یک
بک‌اند کامل (احراز هویت، پایگاه داده و ذخیره‌سازی ابری) استفاده کنید.
"""

import json
import os
import re
import sys
import time
import uuid
import mimetypes
import urllib.parse
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
UPLOADS = DATA / "resumes"
for d in (DATA, UPLOADS):
    d.mkdir(parents=True, exist_ok=True)

RESERVATIONS = DATA / "reservations.json"
RESUMES = DATA / "resumes.json"

MAX_BODY = 3 * 1024 * 1024          # ۳ مگابایت
ALLOWED_CV = (".pdf", ".doc", ".docx")

FA_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def load_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def save_json(path: Path, payload):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def normalize_phone(value: str) -> str:
    digits = (value or "").translate(FA_DIGITS)
    digits = re.sub(r"\D", "", digits)
    if digits.startswith("98") and len(digits) > 10:
        digits = "0" + digits[2:]
    return digits


def clean(value, limit=400) -> str:
    """پاک‌سازی سادهٔ متن ورودی (حذف تگ‌ها و کنترل‌کاراکترها)."""
    text = str(value or "")
    text = re.sub(r"<[^>]*>", "", text)
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text)
    return text.strip()[:limit]


class Handler(SimpleHTTPRequestHandler):
    server_version = "NaranjDemo/1.0"
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".webmanifest": "application/manifest+json",
        ".webp": "image/webp",
        ".woff2": "font/woff2",
        ".json": "application/json; charset=utf-8",
    }

    # ---------- کمکی‌ها ----------
    def _json(self, status: int, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_body(self) -> bytes:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return b""
        if length > MAX_BODY:
            raise ValueError("too-large")
        return self.rfile.read(length)

    def end_headers(self):
        # هدرهای امنیتی و جلوگیری از کش شدن فایل‌های داینامیک
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    # مسیرهایی که هرگز نباید به‌صورت فایل سرو شوند
    BLOCKED_PREFIXES = ("/data", "/__pycache__", "/.git", "/server.py", "/requirements")
    BLOCKED_NAMES = ("/data", "/server.py")

    def _blocked(self) -> bool:
        raw = urllib.parse.unquote(self.path.split("?")[0])
        segments = [seg for seg in raw.split("/") if seg not in ("", ".")]
        if ".." in segments:
            return True
        if any(raw.startswith(pref) for pref in self.BLOCKED_PREFIXES):
            return True
        if any(seg.startswith(".") for seg in segments):
            return True
        return raw in self.BLOCKED_NAMES

    # ---------- GET ----------
    def do_GET(self):
        if self._blocked():
            return self._json(403, {"ok": False, "error": "دسترسی به این مسیر مجاز نیست."})
        path = self.path.split("?")[0]

        if path == "/api/reservations":
            items = load_json(RESERVATIONS, [])
            return self._json(200, {"items": items, "count": len(items)})

        if path == "/api/stats":
            reservations = load_json(RESERVATIONS, [])
            resumes = load_json(RESUMES, [])
            guests = sum(int(r.get("guests") or 0) for r in reservations)
            today = time.strftime("%Y-%m-%d")
            return self._json(
                200,
                {
                    "reservations": len(reservations),
                    "resumes": len(resumes),
                    "guests": guests,
                    "today": sum(1 for r in reservations if r.get("date") == today),
                    "latest": reservations[-5:][::-1],
                },
            )

        if path == "/api/resumes":
            items = load_json(RESUMES, [])
            return self._json(200, {"items": items, "count": len(items)})

        # دانلود امن رزومه‌های آپلودشده
        m = re.fullmatch(r"/api/resumes/([\w.-]+)", path)
        if m:
            items = load_json(RESUMES, [])
            rec = next((r for r in items if r.get("file") == m.group(1)), None)
            target = (UPLOADS / m.group(1)).resolve()
            if not rec or not str(target).startswith(str(UPLOADS.resolve())) or not target.exists():
                return self._json(404, {"ok": False, "error": "فایل پیدا نشد."})
            data = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/pdf" if target.suffix == ".pdf" else "application/octet-stream")
            self.send_header("Content-Disposition", 'attachment; filename="resume%s"' % target.suffix)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            return self.wfile.write(data)

        if path == "/api/health":
            return self._json(200, {"ok": True, "time": int(time.time())})

        # ریشه → index.html
        if path in ("/", ""):
            self.path = "/index.html"

        return super().do_GET()

    # ---------- POST ----------
    def do_POST(self):
        path = self.path.split("?")[0]
        try:
            if path == "/api/reservations":
                return self._create_reservation()
            if path == "/api/resumes":
                return self._create_resume()
        except ValueError as exc:
            if str(exc) == "too-large":
                return self._json(413, {"ok": False, "error": "حجم درخواست بیش از حد مجاز است."})
            return self._json(400, {"ok": False, "error": "درخواست نامعتبر است."})
        except Exception as exc:  # noqa: BLE001
            self.log_message("server error: %s", exc)
            return self._json(500, {"ok": False, "error": "خطای سرور؛ دوباره تلاش کنید."})
        return self._json(404, {"ok": False, "error": "مسیر پیدا نشد."})

    def do_DELETE(self):
        path = self.path.split("?")[0]
        m = re.fullmatch(r"/api/reservations/([\w-]+)", path)
        if not m:
            return self._json(404, {"ok": False, "error": "مسیر پیدا نشد."})
        items = load_json(RESERVATIONS, [])
        remaining = [r for r in items if r.get("id") != m.group(1)]
        if len(remaining) == len(items):
            return self._json(404, {"ok": False, "error": "رزرو پیدا نشد."})
        save_json(RESERVATIONS, remaining)
        return self._json(200, {"ok": True, "deleted": m.group(1)})

    # ---------- رزرو ----------
    def _create_reservation(self):
        raw = self._read_body()
        try:
            payload = json.loads(raw.decode("utf-8") or "{}")
        except json.JSONDecodeError:
            return self._json(400, {"ok": False, "error": "بدنهٔ JSON نامعتبر است."})

        name = clean(payload.get("name"), 80)
        phone = normalize_phone(payload.get("phone"))
        date = clean(payload.get("date"), 20)
        slot = clean(payload.get("slot"), 12)
        area = clean(payload.get("area") or "فرقی نمی‌کند", 40)
        note = clean(payload.get("note"), 600)
        try:
            guests = int(payload.get("guests") or 0)
        except (TypeError, ValueError):
            guests = 0

        errors = {}
        if len(name) < 3:
            errors["name"] = "نام و نام خانوادگی را کامل بنویسید."
        if not re.fullmatch(r"09\d{9}", phone):
            errors["phone"] = "شمارهٔ موبایل باید ۱۱ رقم و با ۰۹ شروع شود."
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
            errors["date"] = "تاریخ را انتخاب کنید."
        if not slot:
            errors["slot"] = "ساعت را انتخاب کنید."
        if not 1 <= guests <= 12:
            errors["guests"] = "تعداد نفرات باید بین ۱ و ۱۲ باشد."
        if errors:
            return self._json(422, {"ok": False, "errors": errors})

        items = load_json(RESERVATIONS, [])
        # جلوگیری از رزرو تکراری همان روز/ساعت/شماره
        for r in items:
            if r.get("phone") == phone and r.get("date") == date and r.get("slot") == slot:
                return self._json(
                    409,
                    {
                        "ok": False,
                        "errors": {"slot": "برای همین روز و ساعت یک رزرو فعال دارید."},
                        "id": r.get("id"),
                    },
                )

        record = {
            "id": uuid.uuid4().hex[:10],
            "code": "BN-" + uuid.uuid4().hex[:6].upper(),
            "name": name,
            "phone": phone,
            "date": date,
            "slot": slot,
            "guests": guests,
            "area": area,
            "note": note,
            "status": "new",
            "created_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        }
        items.append(record)
        save_json(RESERVATIONS, items[-500:])
        self.log_message("reservation %s (%s, %s %s)", record["code"], name, date, slot)
        return self._json(201, {"ok": True, "reservation": record})

    # ---------- رزومه ----------
    def _create_resume(self):
        raw = self._read_body()
        ctype = self.headers.get("Content-Type") or ""
        m = re.search(r"boundary=(.+)$", ctype)
        if "multipart/form-data" not in ctype or not m:
            return self._json(400, {"ok": False, "error": "فرم باید multipart باشد."})

        fields, files = parse_multipart(raw, m.group(1).strip('"'))

        name = clean(fields.get("name"), 80)
        phone = normalize_phone(fields.get("phone"))
        role = clean(fields.get("role"), 60)
        errors = {}
        if len(name) < 3:
            errors["name"] = "نام و نام خانوادگی را کامل بنویسید."
        if not re.fullmatch(r"09\d{9}", phone):
            errors["phone"] = "شمارهٔ موبایل معتبر نیست."

        upload = files.get("file")
        stored = None
        if upload and upload.get("filename"):
            filename = os.path.basename(upload["filename"])
            ext = Path(filename).suffix.lower()
            if ext not in ALLOWED_CV:
                errors["file"] = "فقط فایل PDF یا Word قبول می‌شود."
            elif len(upload["data"]) > 2 * 1024 * 1024:
                errors["file"] = "حجم فایل باید کمتر از ۲ مگابایت باشد."
            else:
                stored = f"{uuid.uuid4().hex[:10]}{ext}"
                (UPLOADS / stored).write_bytes(upload["data"])
        else:
            errors["file"] = "فایل رزومه را انتخاب کنید."

        if errors:
            return self._json(422, {"ok": False, "errors": errors})

        items = load_json(RESUMES, [])
        record = {
            "id": uuid.uuid4().hex[:10],
            "name": name,
            "phone": phone,
            "role": role,
            "file": stored,
            "original_name": os.path.basename(upload["filename"]),
            "size": len(upload["data"]),
            "status": "new",
            "created_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        }
        items.append(record)
        save_json(RESUMES, items[-500:])
        self.log_message("resume %s (%s)", record["id"], name)
        return self._json(201, {"ok": True, "resume": record})


def parse_multipart(body: bytes, boundary: str):
    """تجزیهٔ سادهٔ multipart/form-data بدون وابستگی خارجی."""
    fields, files = {}, {}
    sep = b"--" + boundary.encode()
    for part in body.split(sep):
        if not part or part in (b"--\r\n", b"--"):
            continue
        part = part.lstrip(b"\r\n")
        if b"\r\n\r\n" not in part:
            continue
        head, data = part.split(b"\r\n\r\n", 1)
        if data.endswith(b"\r\n"):
            data = data[:-2]
        header_text = head.decode("utf-8", "replace")
        disp = next((ln for ln in header_text.split("\r\n") if ln.lower().startswith("content-disposition")), "")
        name_m = re.search(r'name="([^"]*)"', disp)
        file_m = re.search(r'filename="([^"]*)"', disp)
        if not name_m:
            continue
        key = name_m.group(1)
        if file_m:
            files[key] = {"filename": file_m.group(1), "data": data}
        else:
            fields[key] = data.decode("utf-8", "replace")
    return fields, files


def main():
    port = int(os.environ.get("PORT", "4173"))
    mimetypes.add_type("font/woff2", ".woff2")
    mimetypes.add_type("image/webp", ".webp")
    mimetypes.add_type("application/manifest+json", ".webmanifest")

    class Server(ThreadingHTTPServer):
        daemon_threads = True
        allow_reuse_address = True

    def factory(*args, **kwargs):
        return Handler(*args, directory=str(ROOT), **kwargs)

    with Server(("0.0.0.0", port), factory) as httpd:
        print(f"باغ نارنج روی http://0.0.0.0:{port} اجرا شد  ·  data/ برای ذخیره‌سازی")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nخداحافظ!")


if __name__ == "__main__":
    main()
