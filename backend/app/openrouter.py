"""Small server-side client for OpenRouter chat completions."""

import asyncio
import json
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

MODEL = "openai/gpt-oss-120b"
CHAT_COMPLETIONS_URL = "https://openrouter.ai/api/v1/chat/completions"
REQUEST_TIMEOUT_SECONDS = 30


class OpenRouterError(Exception):
    """A safe, user-facing OpenRouter failure without provider response data."""


class OpenRouterConfigurationError(OpenRouterError):
    """OpenRouter cannot be called because the runtime key is missing."""


def _send_request(request: Request) -> bytes:
    with urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
        return response.read()


async def chat_completion(messages: list[dict[str, str]]) -> str:
    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise OpenRouterConfigurationError(
            "OpenRouter is not configured: OPENROUTER_API_KEY is missing."
        )

    payload = json.dumps({"model": MODEL, "messages": messages}).encode("utf-8")
    request = Request(
        CHAT_COMPLETIONS_URL,
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )

    try:
        response_body = await asyncio.to_thread(_send_request, request)
    except HTTPError as error:
        raise OpenRouterError(f"OpenRouter returned HTTP {error.code}.") from None
    except (URLError, TimeoutError, OSError):
        raise OpenRouterError("Could not connect to OpenRouter.") from None

    try:
        response = json.loads(response_body)
        content = response["choices"][0]["message"]["content"]
    except (json.JSONDecodeError, UnicodeDecodeError, KeyError, IndexError, TypeError):
        raise OpenRouterError("OpenRouter returned an invalid response.") from None

    if not isinstance(content, str) or not content.strip():
        raise OpenRouterError("OpenRouter returned an invalid response.")
    return content.strip()


async def _connection_check() -> None:
    answer = await chat_completion(
        [
            {"role": "system", "content": "Answer briefly."},
            {"role": "user", "content": "What is 2+2?"},
        ]
    )
    print(answer)


if __name__ == "__main__":
    try:
        asyncio.run(_connection_check())
    except OpenRouterError as error:
        raise SystemExit(str(error)) from None
