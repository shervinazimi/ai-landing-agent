#!/usr/bin/env python3
"""Send a Telegram notification for the landing-page pipeline.

Env: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, NOTIFY_STATUS (success|failure),
TOPIC_TEXT, RUN_URL. On success reads .result.json for the exact page URL.
All user text is HTML-escaped before it enters the message.
"""
import html
import json
import os
import sys
import urllib.parse
import urllib.request


def main() -> int:
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "")
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "")
    if not token or not chat_id:
        print("Telegram secrets not set; skipping notification.")
        return 0

    status = os.environ.get("NOTIFY_STATUS", "success")
    topic = html.escape(os.environ.get("TOPIC_TEXT", "").strip() or "—")
    run_url = os.environ.get("RUN_URL", "")

    if status == "success":
        result = {}
        if os.path.exists(".result.json"):
            with open(".result.json", encoding="utf-8") as f:
                result = json.load(f)
        title = html.escape(result.get("title", ""))
        url = result.get("url", "https://shervinazimi.github.io/ai-landing-agent/")
        models = result.get("models", {})
        model_line = " · ".join(f"{k}: {html.escape(str(v))}" for k, v in models.items())
        visibility = "عمومی (در گالری)" if result.get("visibility") == "public" else "خصوصی (خارج از گالری)"
        text = (
            "✅ <b>لندینگ‌پیج جدید Shervin AI ساخته و منتشر شد!</b>\n\n"
            f"📝 <b>موضوع:</b> {topic}\n"
            f"🏷️ <b>عنوان صفحه:</b> {title}\n"
            f"👁️ <b>وضعیت:</b> {visibility}\n"
            + (f"🤖 <b>مدل‌ها:</b> {model_line}\n" if model_line else "")
            + f"\n🌐 <b>لینک همین صفحه</b> (حدود ۳۰ ثانیه بعد فعال می‌شود):\n{url}"
        )
    else:
        text = (
            "❌ <b>ساخت لندینگ‌پیج ناموفق بود.</b>\n\n"
            f"📝 <b>موضوع:</b> {topic}\n"
            + (f"🔗 <b>جزئیات اجرا:</b>\n{run_url}" if run_url else "")
        )

    data = urllib.parse.urlencode(
        {"chat_id": chat_id, "parse_mode": "HTML", "text": text}
    ).encode()
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{token}/sendMessage", data=data
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            print("Telegram notification sent:", resp.status)
    except Exception as exc:  # notification must never fail the pipeline
        print("Telegram notification failed:", exc)
    return 0


if __name__ == "__main__":
    sys.exit(main())
