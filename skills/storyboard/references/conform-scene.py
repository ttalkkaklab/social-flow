"""Reapply the selected frame edit to completed upscale stages and copy its audio."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from fractions import Fraction


def digest(path):
    with open(path, "rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def streams(path):
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-of", "json", str(path)
    ]))["streams"]


def sound_hash(path):
    return subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path), "-vn",
                                    "-map", "0:a", "-c", "copy", "-f", "hash", "-hash", "sha256", "-"])


def conform(plan, target, proof):
    edit = plan["edit"]
    original = streams(edit)
    picture = next(s for s in original if s["codec_type"] == "video")
    fps = Fraction(picture["avg_frame_rate"])
    width, height = [picture[k] * 2 ** plan["level"] for k in ("width", "height")]
    frames = int(picture["nb_frames"])
    segments = plan["segments"]
    if (not segments or sum(s["frames"] for s in segments) != frames or
            any(type(v) is not int for s in segments for v in (s["source"], s["inFrame"], s["outFrame"], s["frames"]))):
        raise ValueError("Edit ranges do not match the selected frame count")
    inputs, filters = [], []
    for i, seg in enumerate(segments):
        index, lo, hi, count = (seg[k] for k in ("source", "inFrame", "outFrame", "frames"))
        if not (0 <= index < len(plan["inputs"]) and 0 <= lo < hi and count > 0):
            raise ValueError("Invalid source or frame range")
        source = plan["inputs"][index]["file"]
        meta = next(s for s in streams(source) if s["codec_type"] == "video")
        if (int(meta["nb_frames"]) < hi or Fraction(meta["avg_frame_rate"]) != fps or
                meta["width"] < width or meta["height"] < height):
            raise ValueError("Upscaled source does not cover the edit")
        inputs += ["-threads", "2", "-i", source]
        filters.append(f"[{i}:v]trim=start_frame={lo}:end_frame={hi},settb=1/24000,"
                       f"setpts=(PTS-STARTPTS)/{(hi-lo)/count:.10f},fps={fps},tpad=stop_mode=clone:"
                       f"stop_duration={float(1/fps)+0.01},trim=end_frame={count},crop={width}:{height},"
                       f"setsar=1,format=yuv420p,settb=1/({fps}),setpts=N[v{i}]")
    filters.append("".join(f"[v{i}]" for i in range(len(segments))) + f"concat=n={len(segments)}:v=1:a=0[v]")
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        staged = Path(temp) / "edit.mp4"
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-filter_complex_threads", "2",
                        *inputs, "-i", edit, "-filter_complex", ";".join(filters), "-map", "[v]",
                        "-map", f"{len(segments)}:a?", "-c:a", "copy", "-c:v", "libx264", "-preset", "fast",
                        "-crf", "16", "-threads", "5", "-pix_fmt", "yuv420p", "-r", str(fps),
                        "-movflags", "+faststart", str(staged)], check=True)
        new = streams(staged)
        out = next(s for s in new if s["codec_type"] == "video")
        if (int(out["nb_frames"]), Fraction(out["avg_frame_rate"]), out["width"], out["height"]) != (frames, fps, width, height):
            raise ValueError("Final picture does not match the approved timing and delivery size")
        if any(s["codec_type"] == "audio" for s in original) and sound_hash(staged) != sound_hash(edit):
            raise ValueError("Final audio differs from the approved edit")
        if digest(edit) != plan["editSha256"] or any(digest(s["file"]) != s["sha256"] for s in plan["inputs"]):
            raise ValueError("An edit input changed during conform")
        record = {"id": plan["id"], "sha256": digest(staged), "editSha256": plan["editSha256"],
                  "width": width, "height": height, "frames": frames, "fps": str(fps)}
        staged_proof = Path(temp) / "proof.json"
        staged_proof.write_text(json.dumps(record) + "\n")
        os.replace(staged, target)
        os.replace(staged_proof, proof)


if __name__ == "__main__":
    plan = json.load(sys.stdin)
    target = Path(plan["output"])
    target.parent.mkdir(parents=True, exist_ok=True)
    proof = Path(str(target) + ".json")
    with open(str(target) + ".lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            saved = json.loads(proof.read_text())
        except (FileNotFoundError, json.JSONDecodeError):
            saved = {}
        if not (target.exists() and saved.get("id") == plan["id"] and saved.get("sha256") == digest(target)):
            conform(plan, target, proof)
