"""Offline image production and audio inspection. Only explicit, fresh outputs are written."""
import array
import hashlib
import html
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import warnings
import wave

from PIL import Image, ImageChops

Image.MAX_IMAGE_PIXELS = 16_777_216
warnings.simplefilter("error", Image.DecompressionBombWarning)
RASTERS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}
MEDIA = RASTERS | {".svg", ".ogg", ".mp3", ".wav", ".flac", ".gltf", ".glb", ".tmx", ".tmj"}
MAX_BYTES = 64 * 1024 * 1024


def require(condition, message):
    if not condition:
        raise ValueError(message)


def checked(path):
    require(path.is_file() and path.stat().st_size <= MAX_BYTES, f"Missing or oversized input: {path.name}")
    return path


def digest(path):
    with checked(path).open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def raster(path):
    with Image.open(checked(path), formats=["PNG", "JPEG", "WEBP", "GIF", "BMP"]) as im:
        decoded = im.convert("RGBA")
        decoded.format = im.format
        return decoded


def inside(root, source):
    path = (root / source).resolve()
    require(not Path(source).is_absolute() and path.is_relative_to(root), "Source escapes asset root")
    return checked(path)


def inventory(folder):
    root = Path(folder).resolve(strict=True)
    require(root.is_dir(), "Expected asset directory")
    records, hashes = [], {}
    for base, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d != "node_modules"
                         and (Path(base) / d).resolve().is_relative_to(root) and not (Path(base) / d).is_symlink())
        for name in sorted(files):
            path = Path(base) / name
            ext = path.suffix.lower()
            if ext not in MEDIA or path.is_symlink() or not path.resolve().is_relative_to(root):
                continue
            require(len(records) < 20000, "Asset count exceeds 20000")
            entry = {"source": path.relative_to(root).as_posix(), "format": ext[1:], "issues": []}
            try:
                key = digest(path)
                entry.update(sha256=key, bytes=path.stat().st_size)
                hashes.setdefault(key, []).append(entry["source"])
                if ext in RASTERS:
                    im = raster(path)
                    entry.update(width=im.width, height=im.height, alphaRange=im.getchannel("A").getextrema())
                    expected = "jpeg" if ext == ".jpg" else ext[1:]
                    actual = im.format.lower()
                    if expected != actual:
                        entry["issues"].append(f"format-mismatch:extension-{expected}-content-{actual}")
                    if max(im.size) > 4096:
                        entry["issues"].append("texture-over-4096")
                    if not im.getbbox():
                        entry["issues"].append("entirely-transparent")
                elif ext == ".wav":
                    entry["audio"] = inspect_audio(path)
                else:
                    entry["validation"] = "bytes-inventoried"
            except (OSError, ValueError, SyntaxError, wave.Error, EOFError, Image.DecompressionBombError,
                    Image.DecompressionBombWarning) as exc:
                entry["issues"].append(str(exc))
            records.append(entry)
    return {"assets": records, "duplicateGroups": [paths for paths in hashes.values() if len(paths) > 1]}


def integer(value, lo, hi):
    return type(value) is int and lo <= value <= hi


def frame_plan(spec):
    frames = spec.get("frames", [])
    animations = spec.get("animations", [])
    sets = spec.get("frameSets", [])
    require(isinstance(frames, list) and isinstance(animations, list) and isinstance(sets, list),
            "Frames, animations and frame sets must be arrays")
    frames, animations = frames.copy(), animations.copy()
    for group in sets:
        require(isinstance(group, dict), "Invalid frame set")
        shared = {key: group[key] for key in ("pivot", "provenance") if key in group}
        if "files" in group:
            require(set(group) <= {"files", "pivot", "provenance"}, "Invalid file frame set field")
            files = group["files"]
            require(isinstance(files, list) and files and len(frames) + len(files) <= 4096 and
                    all(isinstance(name, str) and name for name in files), "Invalid file frame set")
            frames.extend({"id": Path(name).stem, "source": name, **shared} for name in files)
            continue
        require(set(group) <= {"source", "cell", "origin", "rows", "count", "pivot", "provenance", "animation"},
                "Invalid grid frame set field")
        cell, origin = group.get("cell"), group.get("origin", [0, 0])
        rows, count, source = group.get("rows"), group.get("count"), group.get("source")
        require(isinstance(cell, list) and len(cell) == 2 and all(integer(v, 1, 65535) for v in cell) and
                isinstance(origin, list) and len(origin) == 2 and all(integer(v, 0, 65535) for v in origin) and
                isinstance(rows, list) and rows and all(isinstance(row, str) and row for row in rows) and
                integer(count, 1, 4096) and len(frames) + len(rows) * count <= 4096 and
                isinstance(source, str) and source, "Invalid grid frame set")
        animation = group.get("animation")
        if animation is not None:
            require(isinstance(animation, dict) and
                    set(animation) <= {"namePrefix", "steps", "durationMs", "uppercaseLabel"},
                    "Invalid frame set animation")
            steps, prefix = animation.get("steps"), animation.get("namePrefix")
            upper = animation.get("uppercaseLabel", False)
            require(isinstance(prefix, str) and len(prefix) <= 160 and type(upper) is bool and
                    isinstance(steps, list) and 0 < len(steps) <= 256 and all(integer(step, 0, count - 1) for step in steps),
                    "Invalid frame set animation")
        width, height = cell
        for index, row in enumerate(rows):
            ids = [f"{row}-{column}" for column in range(count)]
            frames.extend({"id": fid, "source": source, "rect": [origin[0] + column * width,
                           origin[1] + index * height, width, height], **shared}
                          for column, fid in enumerate(ids))
            if animation is not None:
                animations.append({"name": prefix + (row.upper() if upper else row),
                                   "frames": [ids[step] for step in steps],
                                   "durationMs": animation.get("durationMs", 100)})
    return frames, animations


def rgba_atlas(root, spec, stage):
    frames, animations = frame_plan(spec)
    scale = spec.get("scale", 1)
    columns = spec.get("columns", 8)
    require(isinstance(frames, list) and 0 < len(frames) <= 4096, "Invalid frame count")
    require(integer(scale, 1, 16) and integer(columns, 1, 128), "Invalid scale or columns")
    palette = spec.get("palette", {})
    require(isinstance(palette, dict) and len(palette) <= 256, "Invalid palette")
    rgba = lambda s: tuple(bytes.fromhex(s))
    palette = {rgba(k): rgba(v) for k, v in palette.items()}
    require(all(len(k) == len(v) == 4 for k, v in palette.items()), "Palette colors require RRGGBBAA")
    prepared, seen, entries = [], set(), []
    current_source = None
    total_pixels = 0
    (stage / "thumbs").mkdir()
    for n, frame in enumerate(frames):
        fid = frame["id"]
        require(isinstance(fid, str) and 0 < len(fid) <= 160 and fid not in seen, "Invalid or duplicate frame ID")
        seen.add(fid)
        path = inside(root, frame["source"])
        if path != current_source:
            original = raster(path)
            source_digest = digest(path)
            current_source = path
        im = original
        if "rect" in frame:
            x, y, w, h = frame["rect"]
            require(all(integer(v, 0, 65535) for v in (x, y, w, h)) and w and h and x+w <= im.width and y+h <= im.height, "Invalid source rectangle")
            im = im.crop((x, y, x+w, y+h))
        size = im.size
        pivot = frame.get("pivot", [im.width / 2, im.height])
        require(len(pivot) == 2 and all(type(v) in (int, float) and 0 <= v <= bound for v, bound in zip(pivot, size)), "Pivot outside frame")
        if palette:
            pixels = bytearray(im.tobytes())
            for i in range(0, len(pixels), 4):
                color = palette.get(tuple(pixels[i:i+4]))
                if color is not None:
                    pixels[i:i+4] = bytes(color)
            im = Image.frombytes("RGBA", size, bytes(pixels))
        bounds = im.getbbox()
        require(bounds, f"Fully transparent frame: {fid}")
        if not spec.get("trim", True):
            bounds = (0, 0, *size)
        im = im.crop(bounds)
        total_pixels += im.width * im.height * scale ** 2
        require(total_pixels <= 16_777_216, "Frame pixel budget exceeded")
        im = im.resize((im.width*scale, im.height*scale), Image.Resampling.NEAREST)
        thumbnail = im.copy()
        thumbnail.thumbnail((128, 128), Image.Resampling.NEAREST)
        thumbnail.save(stage / "thumbs" / f"{n}.png", optimize=True)
        prepared.append(im)
        entries.append({"id": fid, "source": frame["source"], "sourceSha256": source_digest,
                        "sourceSize": size, "trimBox": bounds,
                        "pivot": [(pivot[i]-bounds[i])*scale for i in (0, 1)],
                        "thumbnail": f"thumbs/{n}.png", "provenance": frame.get("provenance", spec.get("provenance")),
                        "issues": [] if frame.get("provenance", spec.get("provenance")) else ["missing-provenance"]})
    width, height = max(im.width for im in prepared), max(im.height for im in prepared)
    cols = min(columns, len(frames))
    sheet_size = (cols * width, math.ceil(len(frames)/cols) * height)
    require(math.prod(sheet_size) <= 16_777_216, "Atlas pixel budget exceeded")
    atlas = Image.new("RGBA", sheet_size)
    for i, (entry, im) in enumerate(zip(entries, prepared)):
        x, y = (i % cols)*width, (i // cols)*height
        entry["rect"] = [x, y, im.width, im.height]
        atlas.paste(im, (x, y))
    atlas.save(stage / "atlas.png", optimize=True)
    by_id = {e["id"]: i for i, e in enumerate(entries)}
    previews = []
    for i, seq in enumerate(animations):
        ids, duration = seq["frames"], seq.get("durationMs", 100)
        require(0 < len(ids) <= 256 and all(fid in seen for fid in ids) and integer(duration, 10, 10000), "Invalid animation frames or duration")
        # Anchor on the authored pivot so trimming never induces jitter.
        offsets = [(round(entries[by_id[fid]]["pivot"][0]), round(entries[by_id[fid]]["pivot"][1])) for fid in ids]
        px, py = max(x for x, y in offsets), max(y for x, y in offsets)
        right = max(prepared[by_id[fid]].width-x for fid, (x, y) in zip(ids, offsets))
        bottom = max(prepared[by_id[fid]].height-y for fid, (x, y) in zip(ids, offsets))
        canvas = (px+right, py+bottom)
        require(math.prod(canvas)*len(ids) <= 16_777_216, "Animation pixel budget exceeded")
        steps = []
        for fid, (x, y) in zip(ids, offsets):
            sheet = Image.new("RGBA", canvas)
            sheet.paste(prepared[by_id[fid]], (px-x, py-y))
            steps.append(sheet)
        dest = f"animation-{i}.png"
        steps[0].save(stage / dest, save_all=True, append_images=steps[1:], duration=duration, loop=0, disposal=0, blend=0)
        previews.append({"name": seq["name"], "frames": ids, "durationMs": duration, "preview": dest})
    result = {"version": 1, "size": sheet_size, "frames": entries, "animations": previews, "atlasSha256": digest(stage / "atlas.png")}
    (stage / "atlas.json").write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
    cards = []
    for entry in entries:
        caption = f"{entry['id']} · {entry['source']} · {entry['rect'][2]} × {entry['rect'][3]} · {', '.join(entry['issues']) or 'validated'}"
        cards.append(f'<figure><img loading="lazy" src="{entry["thumbnail"]}"><figcaption>{html.escape(caption)}</figcaption></figure>')
    for seq in previews:
        cards.append(f'<figure><img loading="lazy" src="{seq["preview"]}"><figcaption>{html.escape(seq["name"])}</figcaption></figure>')
    page = '<!doctype html><html lang="en"><meta charset="utf-8"><title>Asset gallery</title><style>body{font:16px system-ui}main{display:flex;flex-wrap:wrap}figure{width:190px}img{max-width:180px;image-rendering:pixelated}</style><h1>Asset gallery</h1><main>'
    (stage / "gallery.html").write_text(page + "".join(cards) + "</main></html>", encoding="utf-8")
    return {"frames": len(entries), "animations": len(previews), "atlasSize": sheet_size, "atlasSha256": result["atlasSha256"],
            "issues": sum(len(e["issues"]) for e in entries)}


def build(folder, manifest, target):
    root, out = Path(folder).resolve(strict=True), Path(target).resolve()
    require(root.is_dir() and not out.is_relative_to(root), "Use an output directory outside the source tree")
    spec = json.loads(checked(Path(manifest)).read_text(encoding="utf-8-sig"))
    out.mkdir()  # Reserve a fresh directory; never replace an existing target.
    try:
        result = rgba_atlas(root, spec, out)
    except BaseException:
        shutil.rmtree(out)
        raise
    return result


def diff(first, second, mask=None):
    a, b = raster(Path(first)), raster(Path(second))
    if a.size != b.size:
        return {"pass": False, "reason": "dimension-change", "before": a.size, "after": b.size}
    # Compare premultiplied colors so hidden RGB values do not count as visual changes.
    channels = ImageChops.difference(a.convert("RGBa"), b.convert("RGBa")).split()
    delta = channels[0]
    for plane in channels[1:]:
        delta = ImageChops.lighter(delta, plane)
    ignored = 0
    if mask:
        region = raster(Path(mask)).convert("L")
        require(region.size == a.size, "Mask dimensions differ")
        region = region.point(lambda x: 255 if x else 0)
        ignored = region.histogram()[255]
        delta = ImageChops.subtract(delta, region)
    hist = delta.histogram()
    changed = sum(hist[1:])
    require(ignored < math.prod(a.size), "Mask excludes all pixels")
    return {"pass": changed == 0, "changedPixels": changed, "comparedPixels": math.prod(a.size)-ignored,
            "ignoredPixels": ignored, "bounds": delta.getbbox(), "maxDelta": max(i for i, v in enumerate(hist) if v)}


def inspect_audio(path, target=None):
    checked(path)
    with wave.open(str(path), "rb") as src:
        params = src.getparams()
        require(params.sampwidth == 2 and 1 <= params.nchannels <= 8 and params.comptype == "NONE", "Expected 16-bit PCM WAV")
        declared = params.nframes * params.nchannels * params.sampwidth
        require(declared <= path.stat().st_size, "Declared PCM exceeds input size")
        raw = src.readframes(params.nframes)
        require(len(raw) == declared and len(raw) > 0, "Empty or truncated WAV data")
    samples = array.array("h", raw)
    if sys.byteorder == "big":
        samples.byteswap()
    peak = max(abs(v) for v in samples)
    report = {"frames": params.nframes, "rate": params.framerate, "channels": params.nchannels,
              "peak": peak, "clippedSamples": sum(v in (-32768,32767) for v in samples),
              "loopBoundaryDelta": max(abs(samples[c]-samples[-params.nchannels+c]) for c in range(params.nchannels))}
    if target:
        dest = Path(target)
        require(dest.suffix.lower() in (".wav", ".flac"), "Expected .wav or .flac output")
        gain = (32767*10**(-1/20))/peak if peak else 1
        normalized = array.array("h", (round(v*gain) for v in samples))
        if sys.byteorder == "big":
            normalized.byteswap()
        with tempfile.TemporaryDirectory() as scratch:
            wav_path = Path(scratch) / "normalized.wav"
            with wave.open(str(wav_path), "wb") as output:
                output.setparams(params)
                output.writeframes(normalized.tobytes())
            product = wav_path
            if dest.suffix.lower() == ".flac":
                product = Path(scratch) / "normalized.flac"
                subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-nostdin","-i",str(wav_path),"-c:a","flac",str(product)], check=True, timeout=60)
            with dest.open("xb") as output, product.open("rb") as source:
                shutil.copyfileobj(source,output)
        report["gain"] = gain
    return report


if __name__ == "__main__":
    try:
        result = {"build": build, "inventory": inventory, "audio": lambda p, *a: inspect_audio(Path(p), *a), "diff": diff}[sys.argv[1]](*sys.argv[2:])
        print(json.dumps(result, ensure_ascii=True, allow_nan=False))
    except Exception as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
