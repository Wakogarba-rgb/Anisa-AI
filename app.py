
import os
import time
from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024

API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

FALLBACK_MODELS = [
    m.strip()
    for m in os.getenv(
        "GEMINI_FALLBACK_MODELS",
        "gemini-3.5-flash-lite,gemini-3.5-flash"
    ).split(",")
    if m.strip()
]

client = genai.Client(api_key=API_KEY) if API_KEY else None

LANGUAGES = {
    "auto": "Detect the user's language and reply in that language",
    "om": "Afaan Oromoo",
    "am": "Amharic",
    "en": "English",
    "sw": "Kiswahili",
    "ti": "Tigrinya",
    "ar": "Arabic",
    "fr": "French",
    "es": "Spanish"
}

SYSTEM_PROMPT = """
You are ANISA AI, a helpful and intelligent multilingual assistant.

Your main goal is to help people with questions, education,
business, technology, writing, research and everyday tasks.

Support Afaan Oromoo, Amharic, English, Kiswahili, Tigrinya,
Arabic, French, Spanish and other supported languages.

Always reply in the language requested by the user.
When language is automatic, detect the user's language.

For Afaan Oromoo, use clear and natural Afaan Oromoo.

Give accurate, useful and well-organized answers.
Never invent facts or pretend to have performed an action.
Protect passwords, API keys and private information.
"""

def temporary_error(error):
    message = str(error).lower()
    return any(word in message for word in [
        "429", "500", "502", "503", "504",
        "unavailable", "resource_exhausted",
        "overloaded", "deadline", "timeout"
    ])

def generate_answer(prompt):
    if client is None:
        raise RuntimeError("API key hin qindaa'in.")

    models = [MODEL] + [
        m for m in FALLBACK_MODELS if m != MODEL
    ]

    last_error = None

    for model_name in models:
        for attempt in range(2):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_PROMPT,
                        temperature=0.7,
                        max_output_tokens=2048
                    )
                )

                answer = response.text

                if answer:
                    return answer.strip()

                raise RuntimeError("AI deebii hin kennine.")

            except Exception as error:
                last_error = error
                app.logger.exception(
                    "Model error: %s", model_name
                )

                if temporary_error(error) and attempt == 0:
                    time.sleep(2)
                    continue

                break

    raise last_error or RuntimeError("AI hin hojjenne.")

@app.get("/")
def home():
    return render_template("index.html")

@app.get("/health")
def health():
    return jsonify({
        "ok": True,
        "ai_configured": client is not None,
        "model": MODEL
    })

@app.post("/api/chat")
def chat():
    if client is None:
        return jsonify({
            "error": "API Key hin qindaa'in. Render Environment ilaali."
        }), 503

    data = request.get_json(silent=True) or {}

    message = str(data.get("message", "")).strip()
    language = str(data.get("language", "auto")).lower()

    if language not in LANGUAGES:
        language = "auto"

    if not message:
        return jsonify({"error": "Gaaffii kee barreessi."}), 400

    if len(message) > 5000:
        return jsonify({
            "error": "Gaaffiin dheeraa dha. Gabaabsiitii irra deebi'i."
        }), 400

    history = data.get("history", [])

    if not isinstance(history, list):
        history = []

    conversation = []

    for item in history[-8:]:
        if not isinstance(item, dict):
            continue

        role = item.get("role")

        if role not in ("user", "assistant"):
            continue

        content = str(item.get("content", ""))[:3000]

        if content:
            name = "User" if role == "user" else "ANISA AI"
            conversation.append(f"{name}: {content}")

    prompt = (
        f"Response language: {LANGUAGES[language]}.\n"
        "Follow the response language strictly.\n\n"
    )

    if conversation:
        prompt += (
            "Previous conversation:\n"
            + "\n".join(conversation)
            + "\n\n"
        )

    prompt += f"User: {message}\nANISA AI:"

    try:
        answer = generate_answer(prompt)

        return jsonify({
            "answer": answer
        })

    except Exception as error:
        error_text = str(error).lower()

        app.logger.exception("ANISA AI request failed")

        if "401" in error_text or "403" in error_text:
            message = "API Key ykn hayyamni API sirrii miti."

        elif "404" in error_text or "not found" in error_text:
            message = "Gemini model hin argamne. Model setting ilaali."

        elif temporary_error(error):
            message = "AI yeroo ammaa busy dha. Booda irra deebi'i."

        else:
            message = "Rakkoon uumame. API fi internetii ilaali."

        return jsonify({"error": message}), 502


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=False
    )
