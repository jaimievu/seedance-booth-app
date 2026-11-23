#!/usr/bin/env python3
"""Update the booth's temporary Volcengine keys in .env.local from a pasted
`export VOLCENGINE_...` block. Keeps everything else in the file intact.

Usage: python3 scripts/update_keys.py <path-to-pasted-block.txt>
"""
import re
import sys
from pathlib import Path

ENV = Path(__file__).resolve().parent.parent / ".env.local"


def grab(text, name):
    # matches: export VOLCENGINE_X="value"  or  VOLCENGINE_X=value
    m = re.search(r'%s\s*=\s*"?([^"\n]+?)"?\s*$' % name, text, re.MULTILINE)
    return m.group(1).strip() if m else None


def main() -> int:
    if len(sys.argv) < 2:
        print("No input file given.")
        return 1
    text = Path(sys.argv[1]).read_text()

    ak = grab(text, "VOLCENGINE_ACCESS_KEY")
    sk = grab(text, "VOLCENGINE_SECRET_KEY")
    token = grab(text, "VOLCENGINE_SESSION_TOKEN")

    missing = [n for n, v in [("ACCESS_KEY", ak), ("SECRET_KEY", sk), ("SESSION_TOKEN", token)] if not v]
    if missing:
        print("Could not find: " + ", ".join(missing))
        print("Make sure you pasted all three 'export VOLCENGINE_...' lines.")
        return 1

    if not ENV.exists():
        print(f"{ENV} not found.")
        return 1

    lines = ENV.read_text().splitlines()
    # The five keys in .env.local that these creds feed.
    updates = {
        "VOLCENGINE_SESSION_TOKEN": token,
        "BYTEPLUS_ACCESS_KEY": ak,
        "BYTEPLUS_SECRET_KEY": sk,
        "TOS_ACCESS_KEY": ak,
        "TOS_SECRET_KEY": sk,
    }
    seen = set()
    out = []
    for line in lines:
        key = line.split("=", 1)[0].strip() if "=" in line else ""
        if key in updates:
            out.append(f"{key}={updates[key]}")
            seen.add(key)
        else:
            out.append(line)
    # add any that weren't present
    for k, v in updates.items():
        if k not in seen:
            out.append(f"{k}={v}")

    ENV.write_text("\n".join(out) + "\n")
    kind = "TEMPORARY (expires ~12h)" if ak.startswith("AKTP") else "permanent"
    print(f"Keys updated. Access key: {ak[:8]}… ({kind})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
