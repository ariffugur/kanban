"""Small server-side client for OpenAI chat completions."""

import asyncio
import http.client
import json
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

MODEL = "gpt-6-luna"
CHAT_COMPLETIONS_URL = "https://api.openai.com/v1/chat/completions"
REQUEST_TIMEOUT_SECONDS = 30


class OpenAIError(Exception):
    """A safe, user-facing OpenAI failure without provider response data."""


class OpenAIConfigurationError(OpenAIError):
    """OpenAI cannot be called because the runtime key is missing."""


def _send_request(request: Request) -> bytes:
    with urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
        return response.read()


async def chat_completion(messages: list[dict[str, str]]) -> str:
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise OpenAIConfigurationError(
            "OpenAI is not configured: OPENAI_API_KEY is missing."
        )

    payload = json.dumps(
        {
            "model": MODEL,
            "messages": messages,
            "response_format": {"type": "json_object"},
        }
    ).encode("utf-8")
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
        raise OpenAIError(f"OpenAI returned HTTP {error.code}.") from None
    except (URLError, TimeoutError, OSError, http.client.HTTPException):
        raise OpenAIError("Could not connect to OpenAI.") from None

    try:
        response = json.loads(response_body)
        content = response["choices"][0]["message"]["content"]
    except (json.JSONDecodeError, UnicodeDecodeError, KeyError, IndexError, TypeError):
        raise OpenAIError("OpenAI returned an invalid response.") from None

    if not isinstance(content, str) or not content.strip():
        raise OpenAIError("OpenAI returned an invalid response.")
    return content.strip()


async def _connection_check() -> None:
    answer = await chat_completion(
        [
            {"role": "system", "content": "Reply briefly with a JSON object."},
            {"role": "user", "content": "What is 2+2?"},
        ]
    )
    print(answer)


if __name__ == "__main__":
    try:
        asyncio.run(_connection_check())
    except OpenAIError as error:
        raise SystemExit(str(error)) from None
