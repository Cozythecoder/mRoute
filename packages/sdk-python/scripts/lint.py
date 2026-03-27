from pathlib import Path
import sys


required = [
    Path("src/mroute/__init__.py"),
    Path("src/mroute/client.py"),
    Path("tests/client_test.py"),
]

missing = [str(path) for path in required if not path.exists()]

if missing:
    print("Missing required Python SDK files:", ", ".join(missing))
    sys.exit(1)
