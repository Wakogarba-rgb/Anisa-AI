
import os
import time

from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

app = Flask(__name__)

# Maximum upload size: 5 MB
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024

# Environment variables
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

FALLBACK_MODELS = [
    model.strip()
    for model in os.getenv(
        "GEMINI_FALLBACK_MODELS",
        "gemini-3.5-flash-lite,gemini-3.5-flash"
    ).split(",")
    if model.strip()
]

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_KEY = (
    os.getenv("SUPABASE_PUBLISHABLE_KEY")
    or os.getenv("SUPABASE_KEY", "")
).strip()

client = None

if GEMINI_API_KEY:
    client = genai.Client(api_key=GEMINI_API_KEY)


# =====================================================
# LANGUAGES
# =====================================================

LANGUAGES = {
    "auto": "Detect the language used by the user and reply in that language.",
    "om": "Afaan Oromoo",
    "am": "Amharic",
    "en": "English",
    "sw": "Kiswahili",
    "ti": "Tigrinya",
    "ar": "Arabic",
    "fr": "French",
    "es": "Spanish"
}


# =====================================================
# SYSTEM PROMPT
# =====================================================

SYSTEM_PROMPT = """
You are ANISA AI, a helpful, intelligent and respectful
multilingual AI assistant.

Your main mission is to help people, especially Afaan Oromoo
speakers, with education, technology, research, business,
writing, translation, statistics and everyday questions.

IMPORTANT RULES:

1. Understand and respond in the language requested by the user.
2. If the user writes in Afaan Oromoo, respond in clear,
   natural Afaan Oromoo.
3. If the user selects another language, use that language.
4. If language is set to auto, detect the user's language.
5. Explain difficult topics step by step.
6. Be accurate, honest and respectful.
7. Never invent facts, sources or research results.
8. If you are uncertain, say so.
9. Help with mathematics, statistics, biostatistics,
   programming, research and data analysis.
10. Give practical examples when useful.
11. Do not claim to perform actions that you have not performed.
12. Keep answers organized and easy to understand.

Your name is ANISA AI.
Your purpose is to be a trusted digital assistant.
"""


# =====================================================
# GEMINI AI GENERATION
# =====================================================

def generate_answer(prompt, language="auto", history=None,
                    image_data=None, mime_type=None):

    if not client:
        raise RuntimeError(
            "GEMINI_API_KEY hin qindaa'inne. Render Environment Variables ilaali."
        )

    language_instruction = LANGUAGES.get(
        language,
        LANGUAGES["auto"]
    )

    full_prompt = f"""
{SYSTEM_PROMPT}

RESPONSE LANGUAGE:
{language_instruction}

CONVERSATION HISTORY:
{history or "No previous conversation."}

USER MESSAGE:
{prompt or "Please describe the uploaded image."}
"""

    contents = [full_prompt]

    if image_data:
        image_part = types.Part.from_bytes(
            data=image_data,
            mime_type=mime_type
        )
        contents.append(image_part)

    models = [GEMINI_MODEL] + [
        model for model in FALLBACK_MODELS
        if model != GEMINI_MODEL
    ]

    last_error = None

    for model_name in models:
        for attempt in range(2):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_PROMPT,
                        temperature=0.7,
                        max_output_tokens=2048
                    )
                )

                answer = response.text

                if answer:
                    return answer

                raise RuntimeError("AI deebii duwwaa kenne.")

            except Exception as error:
                last_error = error
                print(
                    f"Gemini error ({model_name}, attempt {attempt + 1}): {error}"
                )

                if attempt == 0:
                    time.sleep(1)

    raise RuntimeError(
        f"Gemini AI yeroo ammaa deebii kennuu hin dandeenye: {last_error}"
    )


# =====================================================
# HOME
# =====================================================

@app.route("/")
def home():
    return render_template("index.html")


# =====================================================
# HEALTH CHECK
# =====================================================

@app.route("/health")
def health():
    return jsonify({
        "status": "ok",
        "app": "ANISA AI",
        "version": "2.0"
    })


# =====================================================
# FRONTEND CONFIGURATION
# =====================================================

@app.route("/api/config", methods=["GET"])
def public_config():

    # Only the Supabase publishable key is returned.
    # Never return a Supabase secret or service-role key.

    return jsonify({
        "supabase_url": SUPABASE_URL,
        "supabase_key": SUPABASE_KEY
    })


# =====================================================
# AI CHAT
# =====================================================

@app.route("/api/chat", methods=["POST"])
def chat():

    data = request.get_json(silent=True) or {}

    message = str(data.get("message", "")).strip()
    language = str(data.get("language", "auto")).strip()

    history = data.get("history", [])

    if not message:
        return jsonify({
            "error": "Maaloo ergaa kee barreessi."
        }), 400

    if len(message) > 5000:
        return jsonify({
            "error": "Ergaan kee dheerateera. Jechoota muraasa hir'isi."
        }), 400

    if not isinstance(history, list):
        history = []

    history = history[-8:]

    history_text = ""

    for item in history:
        if not isinstance(item, dict):
            continue

        role = str(item.get("role", "user"))
        content = str(item.get("content", ""))[:3000]

        if role not in ("user", "assistant"):
            continue

        history_text += f"\n{role}: {content}\n"

    try:
        answer = generate_answer(
            prompt=message,
            language=language,
            history=history_text
        )

        return jsonify({
            "answer": answer,
            "success": True
        })

    except Exception as error:
        print("Chat error:", error)

        return jsonify({
            "error": "Dhiifama, ANISA AI yeroo ammaa deebii kennuu hin dandeenye. Mee irra deebi'i."
        }), 500


# =====================================================
# IMAGE UNDERSTANDING
# =====================================================

@app.route("/api/analyze-image", methods=["POST"])
def analyze_image():

    image = request.files.get("image")

    message = request.form.get("message", "").strip()
    language = request.form.get("language", "auto").strip()

    if not image:
        return jsonify({
            "error": "Maaloo suuraa filadhu."
        }), 400

    allowed_types = {
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif"
    }

    mime_type = image.mimetype

    if mime_type not in allowed_types:
        return jsonify({
            "error": "Suuraa JPG, PNG, WEBP ykn GIF fayyadami."
        }), 400

    image_data = image.read()

    if not image_data:
        return jsonify({
            "error": "Faayilli suuraa duwwaa dha."
        }), 400

    if len(image_data) > 5 * 1024 * 1024:
        return jsonify({
            "error": "Suuraan 5MB ol ta'uu hin qabu."
        }), 400

    if not message:
        message = (
            "Please carefully examine this image and describe "
            "what you can see. Explain important details clearly."
        )

    if len(message) > 5000:
        return jsonify({
            "error": "Ergaan kee dheerateera."
        }), 400

    try:
        answer = generate_answer(
            prompt=message,
            language=language,
            image_data=image_data,
            mime_type=mime_type
        )

        return jsonify({
            "answer": answer,
            "success": True
        })

    except Exception as error:
        print("Image analysis error:", error)

        return jsonify({
            "error": "Dhiifama, suuraa kana xiinxaluu hin dandeenye. Mee irra deebi'i."
        }), 500


# =====================================================
# FILE SIZE ERROR
# =====================================================

@app.errorhandler(413)
def file_too_large(error):
    return jsonify({
        "error": "Faayilli guddaa dha. Faayila 5MB gadi fayyadami."
    }), 413


# =====================================================
# START APPLICATION
# =====================================================

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=False
    )
