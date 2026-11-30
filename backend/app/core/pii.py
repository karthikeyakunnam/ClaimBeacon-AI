"""Responsible-AI redaction boundary.

Microsoft Presidio is the primary detector/anonymizer. A conservative regex
fallback keeps the service safe when the optional NLP model is unavailable in a
developer environment; production installs Presidio from the locked deps.
"""

from __future__ import annotations

import re
from functools import lru_cache
from typing import Any

_EMAIL = re.compile(r"\b[\w.+-]+@[\w.-]+\.\w{2,}\b")
_PHONE = re.compile(r"(?<!\d)(?:\+?\d[\d\s().-]{7,}\d)(?!\d)")
_SSN = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")


@lru_cache(maxsize=1)
def _presidio() -> tuple[Any, Any] | None:
    try:
        from presidio_analyzer import AnalyzerEngine, NlpEngineProvider
        from presidio_anonymizer import AnonymizerEngine

        provider = NlpEngineProvider(
            nlp_configuration={
                "nlp_engine_name": "spacy",
                "models": [{"lang_code": "en", "model_name": "en_core_web_sm"}],
            }
        )
        return (
            AnalyzerEngine(nlp_engine=provider.create_engine(), supported_languages=["en"]),
            AnonymizerEngine(),
        )
    except Exception:  # pragma: no cover - environment/model dependent
        return None


def redact_text(text: str) -> str:
    """Redact PII from free text before it reaches logs, traces, or storage."""
    if not text:
        return text
    from app.core.config import settings

    if not settings.pii_redaction_enabled:
        return text
    engines = _presidio()
    if engines is not None:
        analyzer, anonymizer = engines
        try:
            results = analyzer.analyze(text=text, language="en")
            return anonymizer.anonymize(text=text, analyzer_results=results).text
        except Exception as exc:
            # Presidio can be unavailable when its language model is not
            # installed; continue with the conservative fallback below.
            _ = exc
    redacted = _SSN.sub("<SSN>", text)
    redacted = _EMAIL.sub("<EMAIL>", redacted)
    return _PHONE.sub("<PHONE>", redacted)


def redact_value(value: Any) -> Any:
    if isinstance(value, str):
        return redact_text(value)
    if isinstance(value, list):
        return [redact_value(item) for item in value]
    if isinstance(value, tuple):
        return tuple(redact_value(item) for item in value)
    if isinstance(value, dict):
        return {str(key): redact_value(item) for key, item in value.items()}
    return value


def pii_engine_name() -> str:
    return "presidio" if _presidio() is not None else "regex-fallback"
