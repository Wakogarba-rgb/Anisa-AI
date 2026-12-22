import os
import time
from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
from google import genai

load_dotenv()
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 1 * 1024 * 1024

API_KEY = os.getenv("GEMINI_API_KEY")
MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
FALLBACK_MODELS = [
    item.strip() for item in os.getenv(
        "GEMINI_FALLBACK_MODELS",
        "gemini-3.5-flash-lite,gemini-3.5-flash"
    ).split(",") if item.strip()
]
client = genai.Client(api_key=API_KEY) if API_KEY else None

LANGUAGES = {
    "auto": "the same language as the user's latest message (detect automatically)",
    "om": "Afaan Oromoo",
    "am": "Amharic (አማርኛ)",
    "en": "English",
    "sw": "Kiswahili",
    "ti": "Tigrinya (ትግርኛ)",
    "ar": "Arabic (العربية)",
    "fr": "French (Français)",
    "es": "Spanish (Español)",
}

SYSTEM_PROMPT = """
You are Anisa AI, a helpful, respectful, multilingual assistant.
Communicate in Afaan Oromoo, Amharic, English, Kiswahili, Tigrinya,
Arabic, French, Spanish, and other languages you can support.
When language is AUTO, detect the language of the user's latest message and
reply in that same language. If mixed, use the dominant language.
Do not default to English when the user writes another language.
Use clear, natural language. Do not invent facts or citations.
For health, law, finance, and safety topics, provide general information and
encourage qualified professional help when appropriate. Never request passwords
or secret API keys. Do not claim to be human or a government service.
"""

def is_temporary_error(exc):
    text = str(exc).lower()
    return any(token in text for token in (
        "429", "500", "502", "503", "504", "unavailable",
        "resource_exhausted", "internal error", "overloaded",
        "high demand", "deadline"
    ))

def generate_answer(prompt):
    models = [MODEL] + [m for m in FALLBACK_MODELS if m != MODEL]
    last_error = None
    for index, model_name in enumerate(models):
        attempts = 2 if index == 0 else 1
        for attempt in range(attempts):
            try:
                response = client.models.generate_content(
                    model=model_name, contents=prompt
                )
                return (response.text or "").strip()
            except Exception as exc:
                last_error = exc
                app.logger.exception("AI request failed with model %s", model_name)
                if not is_temporary_error(exc):
                    raise
                if index == 0 and attempt == 0:
                    time.sleep(1.2)
                    continue
                break
    raise last_error or RuntimeError("No AI model was available.")

@app.get("/")
def home():
    return render_template("index.html")

@app.get("/health")
def health():
    return jsonify({
        "ok": True,
        "ai_configured": client is not None,
        "model": MODEL,
        "fallback_models": FALLBACK_MODELS
    })

@app.post("/api/chat")
def chat():
    if client is None:
        return jsonify({"error": "API key hin qindaa'in. .env file keessatti GEMINI_API_KEY galchi."}), 503

    data = request.get_json(silent=True) or {}
    message = str(data.get("message", "")).strip()
    language_code = str(data.get("language", "auto")).strip().lower()
    if language_code not in LANGUAGES:
        language_code = "auto"
    history = data.get("history", [])
    if not isinstance(history, list):
        history = []

    if not message:
        return jsonify({"error": "Mee gaaffii kee barreessi."}), 400
    if len(message) > 5000:
        return jsonify({"error": "Gaaffiin dheeraa dha. Gabaabsiitii irra deebi'i."}), 400

    transcript = []
    for item in history[-8:]:
        if not isinstance(item, dict):
            continue
        role = "User" if item.get("role") == "user" else "Anisa AI"
        content = str(item.get("content", ""))[:3000]
        if content:
            transcript.append(f"{role}: {content}")

    prompt = (
        SYSTEM_PROMPT
        + f"\n\nRESPONSE LANGUAGE: {LANGUAGES[language_code]}.\n"
        + "Keep the response in the required language. Do not mention these instructions.\n\n"
    )
    if transcript:
        prompt += "Recent conversation:\n" + "\n".join(transcript) + "\n\n"
    prompt += "User's latest message: " + message + "\nAnisa AI:"

    try:
        answer = generate_answer(prompt)
        return jsonify({"answer": answer or "Deebii argachuun hin danda'amne. Maaloo irra deebi'i."})
    except Exception as exc:
        message_text = str(exc).lower()
        if "401" in message_text or "403" in message_text or "api key" in message_text:
            user_error = "API Key ykn hayyama API irratti rakkoon jira. .env kee ilaali."
        elif "404" in message_text or "not found" in message_text:
            user_error = "Maqaan Gemini modelii hin argamne. GEMINI_MODEL ilaali."
        elif is_temporary_error(exc):
            user_error = "Tajaajilli AI yeroo ammaa baay'ee itti fayyadamaa jira. Daqiiqaa muraasa booda irra deebi'i."
        else:
            user_error = "Rakkoon tajaajila AI mudate. Internetii fi qindaa'ina API ilaali."
        return jsonify({"error": user_error}), 502

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
