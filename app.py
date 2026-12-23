
import os
import time
import logging

from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

# =====================================================
# APPLICATION
# =====================================================

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ANISA_AI")

# =====================================================
# ENVIRONMENT VARIABLES
# =====================================================

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()

GEMINI_MODEL = os.getenv(
    "GEMINI_MODEL",
    "gemini-3.8-flash"
).strip()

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

# =====================================================
# GEMINI CLIENT
# =====================================================

client = None

if GEMINI_API_KEY:
    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
        logger.info("Gemini client initialized successfully.")
    except Exception:
        logger.exception("Gemini client initialization failed.")
else:
    logger.error("GEMINI_API_KEY is missing.")

# =====================================================
# LANGUAGES
# =====================================================

LANGUAGES = {
    "auto": "Detect the user's language and reply in that language.",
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
# ANISA AI SYSTEM INSTRUCTION
# =====================================================

SYSTEM_PROMPT = """
You are ANISA AI, a helpful, intelligent and respectful
multilingual AI assistant.

Your main mission is to help people, especially Afaan Oromoo
speakers, with education, technology, research, business,
writing, translation, statistics and everyday questions.

IMPORTANT RULES:

1. Understand and respond in the language requested.
2. If the user writes in Afaan Oromoo, use clear,
   natural Afaan Oromoo.
3. If the user selects another language, use that language.
4. If language is auto, detect the user's language.
5. Explain difficult topics step by step.
6. Be accurate, honest and respectful.
7. Never invent facts, sources or research results.
8. If uncertain, clearly say so.
9. Help with mathematics, statistics, biostatistics,
   programming, research and data analysis.
10. Give practical examples when useful.
11. Do not claim to perform actions you have not performed.
12. Keep answers organized and easy to understand.

Your name is ANISA AI.
Your purpose is to be a trusted digital assistant.
"""

# =====================================================
# GEMINI ERROR HANDLING
# =====================================================

def is_temporary_error(error):

    error_text = str(error).upper()

    temporary_codes = [
        "503",
        "429",
        "500",
        "502",
        "504",
        "UNAVAILABLE",
        "RESOURCE_EXHAUSTED",
        "INTERNAL",
        "DEADLINE_EXCEEDED"
    ]

    return any(
        code in error_text
        for code in temporary_codes
    )


# =====================================================
# GEMINI RESPONSE GENERATION
# =====================================================

def generate_answer(
    prompt,
    language="auto",
    history=None,
    image_data=None,
    mime_type=None
):

    if not GEMINI_API_KEY or not client:
        raise RuntimeError(
            "Gemini API key is not configured."
        )

    language_instruction = LANGUAGES.get(
        language,
        LANGUAGES["auto"]
    )

    full_prompt = f"""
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
            mime_type=mime_type or "image/jpeg"
        )

        contents.append(image_part)

    models = [GEMINI_MODEL]

    for model in FALLBACK_MODELS:

        if model not in models:
            models.append(model)

    last_error = None

    for model_name in models:

        for attempt in range(2):

            try:

                logger.info(
                    "Trying Gemini model: %s, attempt: %s",
                    model_name,
                    attempt + 1
                )

                response = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_PROMPT,
                        max_output_tokens=2048
                    )
                )

                answer = response.text

                if answer and answer.strip():

                    logger.info(
                        "Gemini response successful: %s",
                        model_name
                    )

                    return answer.strip()

                raise RuntimeError(
                    "Gemini returned an empty response."
                )

            except Exception as error:

                last_error = error

                logger.warning(
                    "Gemini model %s failed: %s",
                    model_name,
                    error
                )

                if is_temporary_error(error) and attempt < 1:

                    wait_seconds = 3

                    logger.info(
                        "Temporary error. Retrying in %s seconds.",
                        wait_seconds
                    )

                    time.sleep(wait_seconds)

                    continue

                break

    logger.error(
        "All Gemini models failed."
    )

    raise RuntimeError(
        f"All Gemini models failed: {last_error}"
    )


# =====================================================
# HOME PAGE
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
        "app": "ANISA AI",
        "status": "ok",
        "version": "3.0"
    })


# =====================================================
# FRONTEND CONFIGURATION
# =====================================================

@app.route("/api/config", methods=["GET"])
def public_config():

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

    message = str(
        data.get("message", "")
    ).strip()

    language = str(
        data.get("language", "auto")
    ).strip()

    history = data.get("history", [])

    if not message:

        return jsonify({
            "success": False,
            "error": "Maaloo ergaa kee barreessi."
        }), 400

    if len(message) > 5000:

        return jsonify({
            "success": False,
            "error": "Ergaan kee dheerateera."
        }), 400

    if not isinstance(history, list):
        history = []

    history = history[-8:]

    history_text = ""

    for item in history:

        if not isinstance(item, dict):
            continue

        role = str(
            item.get("role", "user")
        )

        content = str(
            item.get(
                "content",
                item.get("text", "")
            )
        )[:3000]

        if role not in ("user", "assistant"):
            continue

        if not content.strip():
            continue

        history_text += (
            f"\n{role}: {content}\n"
        )

    try:

        answer = generate_answer(
            prompt=message,
            language=language,
            history=history_text
        )

        return jsonify({
            "success": True,
            "answer": answer
        })

    except Exception:

        logger.exception(
            "Chat request failed."
        )

        return jsonify({
            "success": False,
            "error": (
                "Dhiifama, ANISA AI yeroo ammaa "
                "deebii kennuu hin dandeenye. "
                "Mee irra deebi'i."
            )
        }), 500


# =====================================================
# IMAGE UNDERSTANDING
# =====================================================

@app.route("/api/analyze-image", methods=["POST"])
def analyze_image():

    image = request.files.get("image")

    message = request.form.get(
        "message", ""
    ).strip()

    language = request.form.get(
        "language", "auto"
    ).strip()

    if not image:

        return jsonify({
            "success": False,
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
            "success": False,
            "error": (
                "JPG, PNG, WEBP ykn GIF fayyadami."
            )
        }), 400

    image_data = image.read()

    if not image_data:

        return jsonify({
            "success": False,
            "error": "Faayilli suuraa duwwaa dha."
        }), 400

    if len(image_data) > 5 * 1024 * 1024:

        return jsonify({
            "success": False,
            "error": "Suuraan 5MB ol ta'uu hin qabu."
        }), 400

    if not message:

        message = (
            "Please carefully examine this image "
            "and describe what you can see. "
            "Explain important details clearly."
        )

    if len(message) > 5000:

        return jsonify({
            "success": False,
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
            "success": True,
            "answer": answer
        })

    except Exception:

        logger.exception(
            "Image analysis failed."
        )

        return jsonify({
            "success": False,
            "error": (
                "Dhiifama, suuraa kana xiinxaluu "
                "hin dandeenye. Mee irra deebi'i."
            )
        }), 500


# =====================================================
# FILE SIZE ERROR
# =====================================================

@app.errorhandler(413)
def file_too_large(error):

    return jsonify({
        "success": False,
        "error": "Faayila 5MB gadi fayyadami."
    }), 413


# =====================================================
# GENERAL ERROR HANDLER
# =====================================================

@app.errorhandler(500)
def internal_error(error):

    logger.exception(
        "Internal server error."
    )

    return jsonify({
        "success": False,
        "error": (
            "Rakkoon server uumameera. "
            "Mee irra deebi'i."
        )
    }), 500


# =====================================================
# START APPLICATION
# =====================================================

if __name__ == "__main__":

    app.run(
        host="0.0.0.0",
        port=int(
            os.environ.get("PORT", 5000)
        ),
        debug=False
    )
