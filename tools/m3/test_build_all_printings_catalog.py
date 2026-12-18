import gzip
import json
import tempfile
import unittest
from pathlib import Path

from build_all_printings_catalog import project_card, transform


class TransformTests(unittest.TestCase):
    def test_projects_all_languages_and_keeps_tokens_but_skips_digital(self):
        rows = [
            {"id": "english", "lang": "en", "name": "Example", "digital": False},
            {"id": "translated", "lang": "es", "name": "Ejemplo", "oracle_id": "oracle",
             "set": "tst", "set_name": "Test", "collector_number": "1", "layout": "transform",
             "card_faces": [{"name": "Anverso", "image_uris": {"normal": "https://img/front.jpg"},
                             "oracle_text": "Frente"},
                            {"name": "Reverso", "image_uris": {"small": "https://img/back.jpg"},
                             "oracle_text": "Atrás"}],
             "all_parts": [{"id": "tok", "name": "Token", "component": "token"},
                           {"id": "other", "name": "Other", "component": "combo_piece"}],
             "legalities": {"commander": "legal"}},
            {"id": "token", "lang": "en", "name": "Token card", "layout": "token", "digital": False},
            {"id": "online-only", "lang": "ja", "name": "Online", "digital": True},
        ]
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "source.jsonl.gz"
            output = Path(directory) / "out.jsonl.gz"
            with gzip.open(source, "wt", encoding="utf-8") as stream:
                for row in rows:
                    stream.write(json.dumps(row, ensure_ascii=False) + "\n")
            count, _, _, skipped = transform(source, output)
            self.assertEqual((count, skipped), (3, 1))
            results = [json.loads(line) for line in gzip.open(output, "rt", encoding="utf-8")]
            self.assertEqual([x["id"] for x in results], ["english", "translated", "token"])
            result = results[1]
            self.assertEqual(result["lang"], "es")
            self.assertEqual(result["oracleText"], "Frente\n//\nAtrás")
            self.assertEqual(result["faces"][0]["images"], {"normal": "https://img/front.jpg"})
            self.assertEqual(result["relatedTokens"], [{"id": "tok", "name": "Token"}])
            self.assertEqual(set(result), {"id", "oracleId", "name", "set", "setName", "collectorNumber",
                "lang", "layout", "frame", "borderColor", "fullArt", "promo", "digital", "finishes",
                "releasedAt", "colorIdentity", "typeLine", "oracleText", "legalCommander", "faces", "relatedTokens"})

    def test_gzip_output_is_deterministic(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "source.gz"
            row = {"id": "x", "lang": "ja", "name": "例", "image_uris": {"png": "https://img/x.png"}}
            with gzip.open(source, "wt", encoding="utf-8") as stream:
                stream.write(json.dumps(row, ensure_ascii=False) + "\n")
            first, second = root / "first.gz", root / "second.gz"
            transform(source, first)
            transform(source, second)
            self.assertEqual(first.read_bytes(), second.read_bytes())

    def test_project_card_keeps_card_level_images_as_one_face(self):
        result = project_card({"id": "x", "lang": "fr", "name": "Carte",
                               "image_uris": {"art_crop": "https://img/x.jpg"}})
        self.assertEqual(result["faces"], [{"name": "Carte", "images": {"artCrop": "https://img/x.jpg"}}])


if __name__ == "__main__":
    unittest.main()
