"""CLI compatibility entry point; implementation lives in xlsx_content_extractor.py."""
import argparse
import json
from xlsx_content_extractor import extract_xlsx

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("file")
    args = parser.parse_args()
    print(json.dumps(extract_xlsx(args.file), ensure_ascii=False, indent=2))
