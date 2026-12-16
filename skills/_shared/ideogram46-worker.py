"""Render one Ideogram 4.6 Dev picture with the mflux MLX port, then exit.

argv[1] is the model directory. stdin holds one JSON request; stdout gets one JSON reply.
"""
import json
import os
from pathlib import Path
import sys
import tempfile
import time

protocol = sys.stdout
sys.stdout = sys.stderr
try:
    request = json.loads(sys.stdin.readline())
    started = time.monotonic()
    from PIL import Image
    from mflux.models.ideogram4_6.ideogram4_6 import Ideogram46

    references = [Image.open(path) for path in request.get("references", [])]
    model = Ideogram46(model_path=sys.argv[1], low_memory=False)
    loaded = time.monotonic()
    image = model.generate_image(
        request["prompt"],
        seed=request["seed"],
        reference_images=references or None,
        width=request.get("width"),
        height=request.get("height"),
        num_steps=request["steps"],
        snapback=request.get("snapback", False),
    )
    output = Path(request["output"])
    with tempfile.NamedTemporaryFile(dir=output.parent, suffix=".png", delete=False) as f:
        tmp = Path(f.name)
    try:
        image.save(tmp, format="PNG")
        os.link(tmp, output)
    finally:
        tmp.unlink(missing_ok=True)
    reply = dict(width=image.width, height=image.height, load_seconds=round(loaded - started, 1),
                 generate_seconds=round(time.monotonic() - loaded, 1))
    code = 0
except Exception as error:
    reply = {"error": f"{type(error).__name__}: {error}"}
    code = 1
print(json.dumps(reply), file=protocol, flush=True)
sys.exit(code)
