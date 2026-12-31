"""Shared helpers. Exit codes for every script: 0 passed, 1 the work failed, 2 the script was used wrongly or refused to run."""
import glob
import hashlib
import json
import os
import re
import sys

import numpy as np

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMAGES = (".png", ".jpg", ".jpeg", ".tif", ".tiff", ".webp")


def project():
    """The project folder: INTENTOS_PROJECT, or the current folder."""
    return os.path.abspath(os.environ.get("INTENTOS_PROJECT", "."))


def state(*parts):
    """A path inside the project's intentos/ folder, where all the records live."""
    return os.path.join(project(), "intentos", *parts)


def here(path):
    """Resolve a path written in a record: absolute, or relative to the project."""
    return path if os.path.isabs(path) else os.path.join(project(), path)


def load(path, what):
    try:
        with open(path, encoding="utf-8-sig") as f:
            return json.load(f)
    except FileNotFoundError:
        refuse(f"{what} is missing: {path}")
    except ValueError as e:
        refuse(f"{what} is not valid JSON ({path}): {e}")


def save(path, data):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def refuse(message):
    print("REFUSED:", message)
    sys.exit(2)


def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()[:20]


def words(text):
    return re.findall(r"[^\W_]+", str(text).lower())


def picture(path, width=None):
    """An image as floats 0..1, shape (h, w, 3). Raises if the file is damaged."""
    from PIL import Image
    im = Image.open(path)
    im.load()
    if im.mode.startswith("I"):                        # 16-bit grey
        im = im.point(lambda v: v / 256).convert("L")
    im = im.convert("RGB")
    if width and im.width != width:
        im = im.resize((width, max(1, round(im.height * width / im.width))), Image.BOX)
    return np.asarray(im, np.float32) / 255


def size_of(path):
    from PIL import Image
    with Image.open(path) as im:
        return im.size


def blank(a):
    """Why a picture (from picture()) shows nothing, or an empty string."""
    if a.mean() < 0.01:
        return "is black"
    if a.std() < 0.01:
        return "is one flat colour"
    return ""


def frame_files(pattern, first, last):
    """{frame: path} for a pattern such as rough/%04d.png or rough/####.png, whether or not each file exists."""
    if "#" in pattern:
        pattern = re.sub(r"#+", lambda m: f"%0{len(m.group())}d", pattern)
    return {f: here(pattern % f) for f in range(first, last)}


class Report:
    """Collects results. Exceptions print first, then faults, then the verdict."""

    def __init__(self, name):
        self.name, self.faults, self.exceptions, self.notes = name, [], [], []

    def fail(self, text):
        self.faults.append(text)

    def excuse(self, text):
        self.exceptions.append(text)

    def note(self, text):
        self.notes.append(text)

    def show(self):
        for title, rows in (("EXCEPTION", self.exceptions), ("FAIL", self.faults), ("note", self.notes)):
            for row in rows:
                print(f"{title}: {row}")
        print(f"{self.name}: " + ("PASS" if not self.faults else f"FAILED, {len(self.faults)} fault(s)"))
        return 1 if self.faults else 0


def allowed(item, report, label):
    """An exception counts only with a reason in words. It is always printed."""
    why = (item or {}).get("why", "") if isinstance(item, dict) else ""
    if len(words(why)) < 4:
        return False
    report.excuse(f"{label}: {why}")
    return True


def run(main):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    sys.exit(main(sys.argv[1:]) or 0)
