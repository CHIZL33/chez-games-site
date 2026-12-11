#!/usr/bin/env python3
"""Fetch public building-demolition permit activity for the High Desert."""

from __future__ import annotations

import csv
import json
import io
import logging
import os
import re
import sys
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlparse

import pdfplumber
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry


ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "bots" / "data" / "permits.json"
HESPERIA_PERMIT_CENTER = "https://www.hesperiaca.gov/1518/Permit-Center"
VICTORVILLE_REPORTS = (
    "https://www.victorvilleca.gov/Government/City-Departments/Building/"
    "Building-Monthly-Issued-Permit-Reports"
)
BARSTOW_REPORTS = (
    "https://www.barstowca.org/departments/community-development-department/"
    "building-safety/monthly-building-reports"
)
DEMO_TERMS = re.compile(r"\b(?:DEMO|DEMOLITION)\b|BLDG\s+MISCELLANEOUS\s*,?\s*DE", re.I)
ROUTINE_TERMS = re.compile(
    r"\b(?:SEPTIC|POOL|PLUMB(?:ING)?|SHEDS?|SHED\s+(?:BLDG|BUILDING)|"
    r"GARDEN\s+SHED|STORAGE\s+SHED)\b",
    re.I,
)
DATE_PATTERN = re.compile(
    r"\b(?:(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})|"
    r"(\d{4})[/-](\d{1,2})[/-](\d{1,2}))\b"
)
ADDRESS_PATTERN = re.compile(
    r"\b\d{1,6}\s+(?:[NSEW]\.?\s+)?[A-Z0-9][A-Z0-9 .#'-]{1,60}?\s+"
    r"(?:ST(?:REET)?|AVE(?:NUE)?|RD|ROAD|DR(?:IVE)?|BLVD|BOULEVARD|"
    r"LN|LANE|CT|COURT|WAY|HWY|HIGHWAY|PL|PLACE|CIR|CIRCLE|TRL|TRAIL|"
    r"PKWY|PARKWAY|TER|TERRACE)\b",
    re.I,
)
PERMIT_PATTERN = re.compile(
    r"\b(?:[A-Z]{1,5}[- ]?)?\d{2,4}[-/]\d{2,8}(?:[-/]\d{1,4})?\b|\b[A-Z]{1,5}\d{5,12}\b",
    re.I,
)
LOG = logging.getLogger("fetch_demos")


class SourceUnavailable(Exception):
    """Raised when an automated report source could not be fetched or parsed."""


def build_session() -> requests.Session:
    retry = Retry(
        total=3,
        connect=3,
        read=3,
        backoff_factor=1,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=frozenset({"GET", "POST"}),
        raise_on_status=False,
    )
    session = requests.Session()
    session.mount("https://", HTTPAdapter(max_retries=retry))
    session.mount("http://", HTTPAdapter(max_retries=retry))
    session.headers.update({"User-Agent": "HighDesertPermitDashboard/1.0 (public-records index)"})
    return session


SESSION = build_session()


def request_get(url: str) -> requests.Response | None:
    try:
        response = SESSION.get(url, timeout=(10, 30))
        response.raise_for_status()
        return response
    except requests.RequestException as exc:
        LOG.warning("Request failed for %s: %s", url, exc)
        return None


def request_post(url: str, *, data: str) -> bool:
    try:
        response = SESSION.post(url, data=data.encode("utf-8"), timeout=(10, 20))
        response.raise_for_status()
        return True
    except requests.RequestException as exc:
        LOG.warning("Notification request failed for %s: %s", url, exc)
        return False


class LinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[dict[str, str]] = []
        self._current: dict[str, str] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() == "a":
            href = dict(attrs).get("href")
            if href:
                self._current = {"href": href, "text": ""}

    def handle_data(self, data: str) -> None:
        if self._current is not None:
            self._current["text"] += data.strip() + " "

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "a" and self._current is not None:
            self.links.append(self._current)
            self._current = None


def report_candidates(page_url: str, html: str) -> list[dict[str, str]]:
    parser = LinkParser()
    parser.feed(html)
    candidates = []
    seen = set()
    for link in parser.links:
        url = urljoin(page_url, link["href"])
        label = f"{link['text']} {url}"
        path = urlparse(url).path.lower()
        is_report = re.search(r"permit|activity|monthly|report", label, re.I)
        is_supported_file = path.endswith((".pdf", ".csv"))
        is_document_center_file = "/documentcenter/view/" in path
        if is_report and (is_supported_file or is_document_center_file):
            if url not in seen:
                candidates.append({"url": url, "label": link["text"].strip() or url})
                seen.add(url)
    return sorted(candidates, key=lambda item: report_sort_key(item), reverse=True)[:12]


def report_sort_key(link: dict[str, str]) -> tuple[int, str]:
    report_name = link["label"] + " " + link["url"]
    date_match = DATE_PATTERN.search(report_name)
    if not date_match:
        year_month = re.search(r"\b(20\d{2})[-_ ]?(0[1-9]|1[0-2])\b", report_name)
        if year_month:
            return (int(year_month.group(1) + year_month.group(2)), link["url"])
        named_month = re.search(
            r"\b(january|february|march|april|may|june|july|august|"
            r"september|october|november|december|jan|feb|mar|apr|jun|"
            r"jul|aug|sep|oct|nov|dec)[-_ ]+(20\d{2})\b",
            report_name,
            re.I,
        )
        if named_month:
            month_name = named_month.group(1).lower()
            month = next(
                index
                for index, name in enumerate(
                    (
                        "january",
                        "february",
                        "march",
                        "april",
                        "may",
                        "june",
                        "july",
                        "august",
                        "september",
                        "october",
                        "november",
                        "december",
                    ),
                    1,
                )
                if name.startswith(month_name)
            )
            return (int(named_month.group(2) + f"{month:02}"), link["url"])
        return (0, link["url"])
    if date_match.group(4):
        return (int(date_match.group(4) + date_match.group(5).zfill(2)), link["url"])
    year = int(date_match.group(3))
    year = year + 2000 if year < 100 else year
    return (year * 100 + int(date_match.group(1)), link["url"])


def normalize_date(value: str) -> str:
    match = DATE_PATTERN.search(value)
    if not match:
        return ""
    try:
        if match.group(4):
            date = datetime(int(match.group(4)), int(match.group(5)), int(match.group(6)))
        else:
            year = int(match.group(3))
            year = year + 2000 if year < 100 else year
            date = datetime(year, int(match.group(1)), int(match.group(2)))
        return date.date().isoformat()
    except ValueError:
        return ""


def header_indices(row: list[str]) -> dict[str, int]:
    mapping: dict[str, int] = {}
    for index, value in enumerate(row):
        normalized = re.sub(r"[^a-z]", "", value.lower())
        if "permit" in normalized and any(word in normalized for word in ("number", "no", "num")):
            mapping.setdefault("permit_number", index)
        elif normalized == "permit":
            mapping.setdefault("permit_number", index)
        if "address" in normalized or "location" in normalized or "site" in normalized:
            mapping.setdefault("address", index)
        if "description" in normalized or "work" in normalized or "project" in normalized:
            mapping.setdefault("description", index)
        if "date" in normalized or "issued" in normalized or "applied" in normalized:
            mapping.setdefault("date", index)
        if "type" in normalized:
            mapping.setdefault("permit_type", index)
    return mapping


def cell_value(row: list[str], columns: dict[str, int], field: str) -> str:
    index = columns.get(field)
    return row[index].strip() if index is not None and index < len(row) else ""


def make_permit(
    raw: str,
    city: str,
    source_url: str,
    columns: dict[str, int] | None = None,
    row: list[str] | None = None,
) -> dict[str, str] | None:
    cleaned = re.sub(r"\s+", " ", raw).strip(" |")
    if not DEMO_TERMS.search(cleaned) or ROUTINE_TERMS.search(cleaned):
        return None
    row = row or []
    columns = columns or {}
    address = cell_value(row, columns, "address")
    if not address:
        address_match = ADDRESS_PATTERN.search(cleaned)
        address = address_match.group(0).strip() if address_match else ""
    permit_number = cell_value(row, columns, "permit_number")
    if not permit_number:
        permit_match = PERMIT_PATTERN.search(cleaned)
        permit_number = permit_match.group(0) if permit_match else ""
    description = cell_value(row, columns, "description") or cleaned
    permit_type = cell_value(row, columns, "permit_type") or "Demolition"
    date = normalize_date(cell_value(row, columns, "date") or cleaned)
    if not address:
        # Retain site/project names when reports do not publish a street address.
        address = next(
            (
                value.strip()
                for value in row
                if value.strip()
                and value.strip() != permit_number
                and not normalize_date(value)
            ),
            "",
        )
    if not address:
        return None
    return {
        "address": address,
        "city": city,
        "permit_number": permit_number,
        "permit_type": permit_type,
        "description": description,
        "date": date,
        "source_url": source_url,
    }


def parse_pdf(pdf_bytes: bytes, city: str, source_url: str) -> list[dict[str, str]]:
    permits: list[dict[str, str]] = []
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables() or []:
                columns: dict[str, int] = {}
                for row in table:
                    cells = [re.sub(r"\s+", " ", cell or "").strip() for cell in row]
                    if not any(cells):
                        continue
                    if any(re.search(r"permit|address|description|issued|project", cell, re.I) for cell in cells):
                        detected = header_indices(cells)
                        if detected:
                            columns = detected
                            continue
                    raw = " | ".join(cells)
                    permit = make_permit(raw, city, source_url, columns, cells)
                    if permit:
                        permits.append(permit)
            text = page.extract_text() or ""
            for line in text.splitlines():
                if DEMO_TERMS.search(line):
                    permit = make_permit(line, city, source_url)
                    if permit:
                        permits.append(permit)
    return permits


def parse_csv(csv_bytes: bytes, city: str, source_url: str) -> list[dict[str, str]]:
    text = csv_bytes.decode("utf-8-sig")
    rows = csv.reader(io.StringIO(text))
    headers = next(rows, None)
    if not headers:
        return []
    columns = header_indices(headers)
    if "address" not in columns:
        raise ValueError("CSV report does not contain a recognized address column")
    permits: list[dict[str, str]] = []
    for row in rows:
        cells = [cell.strip() for cell in row]
        if not any(cells):
            continue
        permit = make_permit(" | ".join(cells), city, source_url, columns, cells)
        if permit:
            permits.append(permit)
    return permits


def scrape_reports(city: str, page_url: str) -> list[dict[str, str]]:
    response = request_get(page_url)
    if response is None:
        raise SourceUnavailable(f"Could not fetch report page {page_url}")
    links = report_candidates(page_url, response.text)
    if not links:
        raise SourceUnavailable(f"No permit activity report links found on {page_url}")
    permits: list[dict[str, str]] = []
    parsed_reports = 0
    for link in links:
        pdf_response = request_get(link["url"])
        if pdf_response is None:
            continue
        try:
            if urlparse(link["url"]).path.lower().endswith(".csv"):
                report_permits = parse_csv(pdf_response.content, city, link["url"])
            elif pdf_response.content.startswith(b"%PDF"):
                report_permits = parse_pdf(pdf_response.content, city, link["url"])
            else:
                LOG.warning("Report link did not return a PDF or CSV: %s", link["url"])
                continue
            parsed_reports += 1
            permits.extend(report_permits)
        except Exception as exc:
            LOG.warning("Could not parse report %s: %s", link["url"], exc)
    if parsed_reports == 0:
        raise SourceUnavailable(f"Could not download or parse any permit reports from {page_url}")
    return permits


# Report sources use shared PDF/CSV adapters. Portal-only sources are listed
# with their official entry point and can be enabled when a public records feed is available.
SOURCES: list[dict[str, Any]] = [
    {"name": "Hesperia", "city": "Hesperia", "report_page": HESPERIA_PERMIT_CENTER},
    {
        "name": "Victorville",
        "city": "Victorville",
        "report_page": VICTORVILLE_REPORTS,
    },
    {"name": "Barstow", "city": "Barstow", "report_page": BARSTOW_REPORTS},
    {
        "name": "Adelanto",
        "city": "Adelanto",
        "portal_url": "https://adelantoca.gov/services/building_safety/index.php",
    },
    {
        "name": "Apple Valley",
        "city": "Apple Valley",
        "portal_url": "https://applevalley.org/business/permit-center/",
    },
    {
        "name": "San Bernardino County EZOP",
        "city": "San Bernardino County",
        "areas": ["Oak Hills", "Phelan", "Lucerne Valley"],
        "portal_url": "https://ezop.sbcounty.gov/",
    },
]


def permit_key(permit: dict[str, Any]) -> tuple[str, str]:
    return (
        re.sub(r"\W+", "", str(permit.get("permit_number", "")).casefold()),
        re.sub(r"\W+", "", str(permit.get("address", "")).casefold()),
    )


def date_sort_key(permit: dict[str, Any]) -> str:
    value = str(permit.get("date", ""))
    return value if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value) else ""


def load_existing() -> dict[str, Any]:
    if not DATA_FILE.exists():
        return {"last_updated": None, "permits": []}
    try:
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Unable to read existing permit data at {DATA_FILE}: {exc}") from exc
    if not isinstance(data, dict) or not isinstance(data.get("permits"), list):
        raise RuntimeError(f"Invalid permit data structure in {DATA_FILE}")
    return data


def notify_new_permits(permits: list[dict[str, str]]) -> None:
    topic = os.environ.get("NTFY_TOPIC", "").strip()
    if not topic or not permits:
        return
    addresses = "\n".join(f"- {permit.get('address', 'Address not listed')}" for permit in permits)
    message = f"{len(permits)} new demolition permit(s):\n{addresses}"
    request_post(f"https://ntfy.sh/{topic}", data=message)


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    existing = load_existing()
    previous = existing["permits"]
    by_key = {permit_key(permit): permit for permit in previous if isinstance(permit, dict)}
    new_permits: list[dict[str, str]] = []
    successful_sources = 0

    for source in SOURCES:
        if not source.get("report_page"):
            LOG.info(
                "No public report feed configured for %s; portal: %s",
                source["name"],
                source["portal_url"],
            )
            continue
        try:
            fetched = scrape_reports(source["city"], source["report_page"])
            successful_sources += 1
        except SourceUnavailable as exc:
            LOG.error("%s: %s", source["name"], exc)
            continue
        except Exception:
            LOG.exception("Source scraper failed for %s", source["name"])
            continue
        for permit in fetched:
            key = permit_key(permit)
            if key in by_key:
                # Keep the existing record if the source only changed formatting.
                continue
            by_key[key] = permit
            new_permits.append(permit)

    if successful_sources == 0:
        LOG.warning("No automated permit sources could be updated; leaving existing data unchanged")
        return 0

    all_permits = sorted(by_key.values(), key=date_sort_key, reverse=True)
    result = {
        "last_updated": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "permits": all_permits,
    }
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    DATA_FILE.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    LOG.info("Saved %d permit(s); found %d new", len(all_permits), len(new_permits))
    notify_new_permits(new_permits)
    return 0


if __name__ == "__main__":
    sys.exit(main())
