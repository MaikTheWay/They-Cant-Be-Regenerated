#!/usr/bin/env python3
"""Build the deterministic all-physical-printings catalog from Scryfall all_cards."""
from __future__ import annotations

import argparse
import gzip
import hashlib
import io
import json
import os
import tempfile
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import BinaryIO, Iterable

ROOT = Path(__file__).resolve().parents[2]
MANIFEST_URL = "https://api.scryfall.com/bulk-data"
USER_AGENT = "ProxyStudio-M3-catalog-builder/1.0 (offline catalog generation)"
IMAGE_KEYS = (("small", "small"), ("normal", "normal"), ("large", "large"),
              ("png", "png"), ("art_crop", "artCrop"), ("border_crop", "borderCrop"))


def request_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as response:
        return json.load(response)


def find_all_cards(manifest: dict) -> dict:
    matches = [item for item in manifest.get("data", []) if item.get("type") == "all_cards"]
    if len(matches) != 1:
        raise ValueError(f"Expected exactly one all_cards entry, found {len(matches)}")
    item = matches[0]
    if not isinstance(item.get("compressed_size"), int) or item["compressed_size"] <= 0:
        raise ValueError("all_cards compressed_size missing or invalid")
    uri = item.get("jsonl_download_uri", "")
    if not uri.startswith("https://data.scryfall.io/"):
        raise ValueError(f"Unexpected all_cards download URL: {uri!r}")
    return item


def download_verified(item: dict, destination: Path) -> str:
    """Download to a temporary sibling; check exact manifest byte count and complete gzip CRC."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=destination.name + ".", suffix=".part", dir=destination.parent)
    os.close(fd)
    tmp = Path(tmp_name)
    digest = hashlib.sha256()
    received = 0
    try:
        req = urllib.request.Request(item["jsonl_download_uri"], headers={
            "User-Agent": USER_AGENT, "Accept": "application/gzip, application/octet-stream, */*"})
        chunk_size = 4 * 1024 * 1024
        with tmp.open("wb") as out:
            for start in range(0, item["compressed_size"], chunk_size):
                end = min(start + chunk_size, item["compressed_size"]) - 1
                expected = end - start + 1
                for attempt in range(3):
                    ranged = urllib.request.Request(item["jsonl_download_uri"], headers={
                        "User-Agent": USER_AGENT, "Accept": "application/gzip, application/octet-stream, */*",
                        "Range": f"bytes={start}-{end}"})
                    try:
                        with urllib.request.urlopen(ranged, timeout=90) as response:
                            data = response.read()
                            expected_range = f"bytes {start}-{end}/{item['compressed_size']}"
                            if response.status != 206 or response.headers.get("Content-Range") != expected_range or len(data) != expected:
                                raise ValueError(f"Invalid range response at {start}: status={response.status}, range={response.headers.get('Content-Range')!r}, bytes={len(data)}")
                        break
                    except (OSError, ValueError):
                        if attempt == 2:
                            raise
                        time.sleep(0.5 * (attempt + 1))
                out.write(data)
                digest.update(data)
                received += len(data)
            out.flush()
            os.fsync(out.fileno())
        if received != item["compressed_size"]:
            raise ValueError(f"Download size mismatch: expected {item['compressed_size']}, got {received}")
        # Read through EOF so gzip trailer/CRC and truncated streams are checked.
        with gzip.open(tmp, "rb") as stream:
            while stream.read(4 * 1024 * 1024):
                pass
        os.replace(tmp, destination)
        return digest.hexdigest()
    finally:
        tmp.unlink(missing_ok=True)


def image_subset(image_uris: dict | None) -> dict:
    uris = image_uris or {}
    return {target: uris[source] for source, target in IMAGE_KEYS if isinstance(uris.get(source), str)}


def project_card(card: dict) -> dict:
    source_faces = card.get("card_faces") or [{"name": card.get("name", ""), "image_uris": card.get("image_uris", {})}]
    faces = [{"name": face.get("name", ""), "images": image_subset(face.get("image_uris"))} for face in source_faces]
    related = {}
    for part in card.get("all_parts") or []:
        if part.get("component") == "token" and part.get("id"):
            related[part["id"]] = {"id": part["id"], "name": part.get("name", "")}
    oracle_text = card.get("oracle_text")
    if oracle_text is None:
        oracle_text = "\n//\n".join(face.get("oracle_text", "") for face in source_faces)
    return {
        "id": card["id"], "oracleId": card.get("oracle_id", ""), "name": card.get("name", ""),
        "set": card.get("set", ""), "setName": card.get("set_name", ""),
        "collectorNumber": card.get("collector_number", ""), "lang": card["lang"],
        "layout": card.get("layout", "normal"), "frame": card.get("frame", ""),
        "borderColor": card.get("border_color", "black"), "fullArt": bool(card.get("full_art", False)),
        "promo": bool(card.get("promo", False)), "digital": bool(card.get("digital", False)),
        "finishes": card.get("finishes") or [], "releasedAt": card.get("released_at"),
        "colorIdentity": card.get("color_identity") or [], "typeLine": card.get("type_line", ""),
        "oracleText": oracle_text or "", "legalCommander": card.get("legalities", {}).get("commander", "not_legal"),
        "faces": faces, "relatedTokens": list(related.values()),
    }


def transform(source: Path, output: Path) -> tuple[int, str, int, int]:
    """Stream all physical all_cards rows into deterministic gzip JSONL; atomically replace output."""
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=output.name + ".", suffix=".part", dir=output.parent)
    os.close(fd)
    tmp = Path(tmp_name)
    count = 0
    content_hash = hashlib.sha256()
    raw_bytes = 0
    skipped_digital = 0
    try:
        with gzip.open(source, "rt", encoding="utf-8", newline="") as rows, tmp.open("wb") as compressed:
            with gzip.GzipFile(fileobj=compressed, mode="wb", compresslevel=9, mtime=0, filename="") as gz:
                with io.TextIOWrapper(gz, encoding="utf-8", newline="") as dest:
                    for line_no, line in enumerate(rows, 1):
                        if not line.strip():
                            continue
                        card = json.loads(line)
                        if card.get("digital") is True:
                            skipped_digital += 1
                            continue
                        if not isinstance(card.get("lang"), str) or not card["lang"]:
                            raise ValueError(f"Record {line_no} lacks a valid lang")
                        record = project_card(card)
                        encoded = (json.dumps(record, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode("utf-8")
                        dest.write(encoded.decode("utf-8"))
                        content_hash.update(encoded)
                        raw_bytes += len(encoded)
                        count += 1
            compressed.flush()
            os.fsync(compressed.fileno())
        # Validate generated gzip before publishing it.
        with gzip.open(tmp, "rb") as check:
            while check.read(4 * 1024 * 1024):
                pass
        os.replace(tmp, output)
        return count, content_hash.hexdigest(), raw_bytes, skipped_digital
    finally:
        tmp.unlink(missing_ok=True)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bulk", type=Path, default=ROOT / ".m3-data/all-cards.jsonl.gz", help="reuse local all_cards .jsonl.gz without network; defaults to .m3-data cache")
    parser.add_argument("--raw-output", type=Path, default=ROOT / ".m3-data/all-cards.jsonl.gz")
    parser.add_argument("--output", type=Path, default=ROOT / "apps/web/public/catalog/all-printings-slim.jsonl.gz.bin")
    parser.add_argument("--manifest-output", type=Path, help="defaults beside --output as all-printings-manifest.json")
    args = parser.parse_args()
    manifest_output = args.manifest_output or args.output.with_name("all-printings-manifest.json")
    if args.bulk.is_file():
        source = args.bulk
        with gzip.open(source, "rb") as check:
            while check.read(4 * 1024 * 1024):
                pass
        source_sha = sha256_file(source)
        item = {"updated_at": None, "jsonl_download_uri": None, "compressed_size": source.stat().st_size}
    else:
        bulk_manifest = request_json(MANIFEST_URL)
        item = find_all_cards(bulk_manifest)
        source = args.raw_output
        source_sha = download_verified(item, source)
    count, content_sha, raw_bytes, skipped_digital = transform(source, args.output)
    output_sha = sha256_file(args.output)
    result = {
        "source": "Scryfall all_cards", "source_updated_at": item.get("updated_at"),
        "source_jsonl_download_uri": item.get("jsonl_download_uri"),
        "source_compressed_bytes": item["compressed_size"], "source_sha256": source_sha,
        "updated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "count": count, "skipped_digital": skipped_digital, "bytes": args.output.stat().st_size, "sha256": output_sha,
        "jsonl_uncompressed_bytes": raw_bytes, "jsonl_sha256": content_sha,
        "compression": "gzip (mtime=0, level=9)",
    }
    manifest_output.parent.mkdir(parents=True, exist_ok=True)
    manifest_output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
