"""Container health probe for the FastAPI service.

Kept as a file so container runtimes do not have to parse a quoted
``python -c`` one-liner from the compose file.
"""

import sys
import urllib.request

URL = "http://127.0.0.1:8000/api/health"


def main() -> int:
    try:
        with urllib.request.urlopen(URL, timeout=4) as response:
            return 0 if response.status == 200 else 1
    except Exception:
        return 1


if __name__ == "__main__":
    sys.exit(main())
