#!/usr/bin/env python3
"""M0 catalog spike: download Scryfall default_cards JSONL.gz, project a slim contract, and measure local lookup."""
from __future__ import annotations
import argparse
from contextlib import nullcontext
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import io
import json
import time
import urllib.error
import urllib.request
from pathlib import Path
try:
    import brotli
except ImportError:
    brotli = None

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".m0-data"
AGENT = "TheyCantBeRegenerated-M0-Spike/0.1 (local playtesting project)"
CHUNK_BYTES = 4 * 1024 * 1024
IMAGE_KEYS = (
    ("small", "small"), ("normal", "normal"), ("large", "large"), ("png", "png"),
    ("art_crop", "artCrop"), ("border_crop", "borderCrop"),
)


def get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def hash_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        while chunk := source.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def download_range(args: tuple[str, int, int, int]) -> tuple[int, bytes]:
    url, start, end, total = args
    expected = end - start + 1
    for attempt in range(1, 4):
        req = urllib.request.Request(url, headers={
            "User-Agent": AGENT,
            "Accept": "application/gzip, application/octet-stream, */*",
            "Range": f"bytes={start}-{end}",
        })
        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                content_range = response.headers.get("Content-Range", "")
                data = response.read()
                if response.status != 206 or content_range != f"bytes {start}-{end}/{total}" or len(data) != expected:
                    raise IOError(f"Invalid range response: status={response.status}, Content-Range={content_range!r}, bytes={len(data)}")
                return start, data
        except (OSError, urllib.error.URLError) as error:
            if attempt == 3:
                raise RuntimeError(f"Failed bulk range {start}-{end} after {attempt} attempts: {error}") from error
            time.sleep(0.5 * 2 ** (attempt - 1))
    raise AssertionError("unreachable")


def image_subset(image_uris: dict | None) -> dict:
    uris = image_uris or {}
    return {target: uris[source] for source, target in IMAGE_KEYS if source in uris}


def project_card(card: dict) -> dict:
    source_faces = card.get("card_faces") or [{
        "name": card.get("name", ""), "image_uris": card.get("image_uris", {}),
    }]
    faces = [{
        "name": face.get("name", ""),
        "images": image_subset(face.get("image_uris")),
    } for face in source_faces]
    related_tokens = {}
    for part in card.get("all_parts", []):
        if part.get("component") == "token":
            related_tokens[part.get("id", "")] = {"id": part.get("id", ""), "name": part.get("name", "")}
    oracle_text = card.get("oracle_text")
    if oracle_text is None:
        oracle_text = "\n//\n".join(face.get("oracle_text", "") for face in source_faces)
    return {
        "id": card["id"],
        "oracleId": card.get("oracle_id", ""),
        "name": card.get("name", ""),
        "set": card.get("set", ""),
        "setName": card.get("set_name", ""),
        "collectorNumber": card.get("collector_number", ""),
        "lang": card.get("lang", "en"),
        "layout": card.get("layout", "normal"),
        "frame": card.get("frame", ""),
        "borderColor": card.get("border_color", "black"),
        "fullArt": card.get("full_art", False),
        "promo": card.get("promo", False),
        "digital": card.get("digital", False),
        "finishes": card.get("finishes", []),
        "releasedAt": card.get("released_at"),
        "colorIdentity": card.get("color_identity", []),
        "typeLine": card.get("type_line", ""),
        "oracleText": oracle_text,
        "legalCommander": card.get("legalities", {}).get("commander", "not_legal"),
        "faces": faces,
        "relatedTokens": list(related_tokens.values()),
    }


def download_current_bulk(raw_path: Path) -> tuple[str, int, float]:
    manifest = get_json("https://api.scryfall.com/bulk-data")
    item = next(x for x in manifest["data"] if x["type"] == "default_cards")
    download = item["jsonl_download_uri"]
    size = item["compressed_size"]
    print(f"bulk_updated_at={item['updated_at']} compressed_bytes_reported={size}")
    print(f"bulk_url={download}")
    head = urllib.request.Request(download, headers={"User-Agent": AGENT, "Accept": "application/gzip, */*"}, method="HEAD")
    with urllib.request.urlopen(head, timeout=30) as response:
        content_length = int(response.headers.get("Content-Length", "-1"))
    if content_length != size:
        raise RuntimeError(f"Bulk size mismatch: manifest={size}, HEAD Content-Length={content_length}")
    ranges = [(download, start, min(start + CHUNK_BYTES, size) - 1, size) for start in range(0, size, CHUNK_BYTES)]
    started = time.perf_counter()
    with ThreadPoolExecutor(max_workers=4) as pool, raw_path.open("wb") as raw:
        downloaded = 0
        for start, data in pool.map(download_range, ranges):
            if start != downloaded:
                raise RuntimeError(f"Non-sequential range: expected offset {downloaded}, got {start}")
            raw.write(data)
            downloaded += len(data)
            print(f"downloaded_bytes={downloaded}/{size}", flush=True)
    if raw_path.stat().st_size != size:
        raise RuntimeError(f"Incomplete bulk file: expected {size}, got {raw_path.stat().st_size}")
    return download, size, time.perf_counter() - started


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reuse-bulk", action="store_true", help="reuse .m0-data/default-cards.jsonl.gz after a verified download")
    parser.add_argument("--include-digital", action="store_true", help="include digital-only printings in the slim index")
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True)
    raw_path = OUT / "default-cards.jsonl.gz"
    if args.reuse_bulk:
        if not raw_path.exists():
            raise FileNotFoundError(f"No bulk file at {raw_path}; run without --reuse-bulk first")
        with gzip.open(raw_path, "rt", encoding="utf-8") as check:
            check.readline()
        source_url, source_size, download_s = "reused local verified bulk", raw_path.stat().st_size, 0.0
    else:
        source_url, source_size, download_s = download_current_bulk(raw_path)
    if raw_path.stat().st_size != source_size:
        raise RuntimeError(f"Incomplete or changed bulk file: expected {source_size}, got {raw_path.stat().st_size}")
    raw_hash = hash_file(raw_path)

    out_path = OUT / "catalog-slim.jsonl.gz.bin"
    brotli_path = OUT / "catalog-slim.jsonl.br"
    brotli_context = brotli_path.open("wb") if brotli else nullcontext(None)
    brotli_quality = 6
    brotli_compressor = brotli.Compressor(quality=brotli_quality, mode=brotli.MODE_TEXT) if brotli else None
    content_hash = hashlib.sha256()
    count = 0
    digital_skipped = 0
    slim_raw_bytes = 0
    started = time.perf_counter()
    with gzip.open(raw_path, "rt", encoding="utf-8") as source, out_path.open("wb") as compressed, brotli_context as brotli_file:
        with gzip.GzipFile(fileobj=compressed, mode="wb", compresslevel=9, mtime=0) as gzip_stream:
            with io.TextIOWrapper(gzip_stream, encoding="utf-8") as dest:
                for line in source:
                    raw_card = json.loads(line)
                    if raw_card.get("digital", False) and not args.include_digital:
                        digital_skipped += 1
                        continue
                    card = project_card(raw_card)
                    encoded = (json.dumps(card, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode()
                    content_hash.update(encoded)
                    slim_raw_bytes += len(encoded)
                    dest.write(encoded.decode())
                    if brotli_compressor and brotli_file:
                        brotli_file.write(brotli_compressor.process(encoded))
                    count += 1
        if brotli_compressor and brotli_file:
            brotli_file.write(brotli_compressor.finish())
    build_s = time.perf_counter() - started

    # Exact name/face lookup baseline; not a browser MiniSearch benchmark.
    names: dict[str, list[int]] = {}
    started = time.perf_counter()
    with gzip.open(out_path, "rt", encoding="utf-8") as stream:
        for idx, line in enumerate(stream):
            card = json.loads(line)
            names.setdefault(card["name"].casefold(), []).append(idx)
            for face in card["faces"]:
                names.setdefault(face["name"].casefold(), []).append(idx)
    index_s = time.perf_counter() - started
    queries = ["lightning bolt", "sol ring", "island", "black lotus", "phyrexian censor", "delver of secrets // insectile aberration"] * 100
    started = time.perf_counter()
    found = sum(bool(names.get(query.casefold())) for query in queries)
    search_ms = (time.perf_counter() - started) * 1000 / len(queries)
    print(json.dumps({
        "source_url": source_url,
        "source_compressed_bytes": source_size,
        "records": count,
        "digital_records_skipped": digital_skipped,
        "slim_jsonl_bytes": slim_raw_bytes,
        "slim_gzip_bytes": out_path.stat().st_size,
        "slim_gzip_mib": round(out_path.stat().st_size / 1048576, 2),
        "slim_brotli_bytes": brotli_path.stat().st_size if brotli_compressor and brotli_path.exists() else None,
        "brotli_quality": brotli_quality if brotli else None,
        "source_sha256": raw_hash,
        "slim_content_sha256": content_hash.hexdigest(),
        "download_seconds": round(download_s, 2),
        "stream_build_seconds": round(build_s, 2),
        "in_memory_index_build_seconds": round(index_s, 2),
        "lookup_queries": len(queries), "lookup_hits": found,
        "avg_exact_lookup_ms": round(search_ms, 5),
        "unique_lookup_keys": len(names),
        "note": "Python dict lookup is a lower-bound proxy, not a MiniSearch/browser benchmark.",
    }, indent=2))


if __name__ == "__main__":
    main()
