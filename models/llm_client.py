# models/llm_client.py
"""
Local LLM client helpers (Ollama or other local LLM HTTP endpoint).
Provides:
- ask_local_llm(prompt) -> str            # simple non-streaming call
- generate_text_from_context(prompt, context) -> str
- stream_local_llm(prompt) -> generator  # yields chunks (for SSE use)
Configuration via env:
  OLLAMA_URL (default http://localhost:11434/api/generate)
  LOCAL_MODEL (default 'mistral')
"""

import os
import requests
import json
from typing import Generator

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434/api/generate")
LOCAL_MODEL = os.getenv("LOCAL_MODEL") or "mistral:7b-instruct-q4_0"


def _post_local(payload: dict, timeout: int = 120):
    """
    Helper: POST to local LLM endpoint and return response object.
    Adjust headers if your local server needs them.
    """
    try:
        r = requests.post(OLLAMA_URL, json=payload, timeout=timeout)
        r.raise_for_status()
        return r
    except Exception as e:
        # bubble up for caller to handle
        raise RuntimeError(f"Local LLM request failed: {e}")


def ask_local_llm(prompt: str, model: str = None, timeout: int = 120) -> str:
    """
    Non-streaming call to local LLM endpoint.
    Returns final text (string). Does NOT stream.
    """
    mdl = model or LOCAL_MODEL
    payload = {"model": mdl, "prompt": prompt, "stream": False}
    try:
        resp = _post_local(payload, timeout=timeout)
        # many local endpoints return JSON with 'response' or 'text'
        try:
            data = resp.json()
            if isinstance(data, dict):
                # common shapes: {"response": "..."} or {"text":"..."} or {"result":"..."}
                for k in ("response", "text", "result"):
                    if k in data and isinstance(data[k], str):
                        return data[k].strip()
                # fallback: join string values
                vals = [v for v in data.values() if isinstance(v, str)]
                return vals[0].strip() if vals else json.dumps(data)[:2000]
            return str(data)
        except ValueError:
            # not json, return text
            return resp.text.strip()
    except Exception as e:
        return f"[Local LLM error] {e}"


def generate_text_from_context(prompt: str, context: str = "", model: str = None, timeout: int = 120) -> str:
    """
    Backwards-compatible function expected by rag_pipeline.py.
    Combines context + prompt into a single prompt and returns the LLM answer.
    """
    # Build combined prompt: context then instruction
    combined = ""
    if context:
        combined += f"CONTEXT:\n{context}\n\n"
    combined += f"INSTRUCTION:\n{prompt}\n\nANSWER:"
    return ask_local_llm(combined, model=model, timeout=timeout)


def stream_local_llm(prompt: str, model: str = None, timeout: int = 300) -> Generator[str, None, None]:
    """
    Streaming generator for SSE chat.
    Attempts to use a streaming endpoint (if local server supports it).
    Yields text chunks.
    If streaming is unsupported, yields a single full response at the end.
    """
    mdl = model or LOCAL_MODEL
    payload = {"model": mdl, "prompt": prompt, "stream": True}
    try:
        # Use requests stream if endpoint supports newline-delimited JSON chunks
        with requests.post(OLLAMA_URL, json=payload, stream=True, timeout=timeout) as r:
            r.raise_for_status()
            for line in r.iter_lines(decode_unicode=True):
                if not line:
                    continue
                # some servers send plain text; some send JSON per-line
                try:
                    obj = json.loads(line)
                    # support tokens under 'response' or 'text'
                    token = obj.get("response") or obj.get("text") or ""
                    if token:
                        yield token
                except Exception:
                    # not JSON — yield raw chunk
                    yield line
    except Exception as e:
        # fallback: non-streaming
        try:
            full = ask_local_llm(prompt, model=mdl, timeout=timeout)
            yield full
        except Exception as e2:
            yield f"[Local stream error] {e} | fallback error: {e2}"
