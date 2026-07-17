#!/usr/bin/env python3
"""Extract the combined audit workbook into JSON for the web dashboard."""
import json
import re
import openpyxl
from datetime import datetime, date

SRC = "/Users/katebarranco/Downloads/AI Company x Election Policy Audit.xlsx"
OUT = "/Users/katebarranco/Desktop/MVP/civic-ai-election-tracker/data/data.json"

wb = openpyxl.load_workbook(SRC, data_only=True)

# ---------- Company Audit ----------
ws = wb["Company Audit"]
headers = [c.value for c in ws[1]]


def row_dict(row):
    return {headers[i]: row[i] for i in range(len(headers))}


companies = []
for r in ws.iter_rows(min_row=2, values_only=True):
    d = row_dict(r)
    companies.append(d)

# ---------- All Pages (Detail) ----------
ws2 = wb["All Pages (Detail)"]
headers2 = [c.value for c in ws2[1]]

# capture hyperlinks (URL column)
url_col_idx = headers2.index("URL")

pages = []
for i, r in enumerate(ws2.iter_rows(min_row=2), start=2):
    vals = [c.value for c in r]
    d = {headers2[j]: vals[j] for j in range(len(headers2))}
    # try to recover hyperlink target if text differs
    cell = r[url_col_idx]
    if cell.hyperlink and cell.hyperlink.target:
        d["URL"] = cell.hyperlink.target
    pages.append(d)

print(f"Companies: {len(companies)}  Pages: {len(pages)}")


# ---------- Normalize dates for timeline ----------
MONTHS = {
    m.lower(): i
    for i, m in enumerate(
        [
            "",
            "January",
            "February",
            "March",
            "April",
            "May",
            "June",
            "July",
            "August",
            "September",
            "October",
            "November",
            "December",
        ]
    )
}
MONTH_ABBR = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "sept": 9, "oct": 10, "nov": 11, "dec": 12,
}


def parse_date(val):
    """Best-effort parse of messy date strings into (iso_date_or_none, sort_key, display_str)."""
    if val is None:
        return None, "0000-00", "Undated"
    if isinstance(val, (datetime, date)):
        iso = val.strftime("%Y-%m-%d")
        return iso, val.strftime("%Y-%m"), val.strftime("%B %Y")
    s = str(val).strip()
    if not s or s.lower() in ("n/a", "unknown", "undated", "not dated", "none"):
        return None, "0000-00", "Undated"

    # Month Year e.g. "July 2025" / "Jul 2025"
    m = re.search(r"(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})", s, re.I)
    if m:
        mon = MONTHS[m.group(1).lower()]
        yr = int(m.group(2))
        return f"{yr}-{mon:02d}-01", f"{yr}-{mon:02d}", f"{m.group(1).title()} {yr}"

    m = re.search(r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+(\d{4})", s, re.I)
    if m:
        mon = MONTH_ABBR[m.group(1).lower()]
        yr = int(m.group(2))
        return f"{yr}-{mon:02d}-01", f"{yr}-{mon:02d}", f"{['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][mon]} {yr}"

    # Just a year, e.g. "2024" or "2023 (ongoing)"
    m = re.search(r"\b(20\d{2})\b", s)
    if m:
        yr = int(m.group(1))
        return f"{yr}-01-01", f"{yr}-00", f"{yr}"

    return None, "0000-00", s[:40] if s else "Undated"


for p in pages:
    iso, sort_key, display = parse_date(p.get("Publish/Update Date"))
    p["_date_iso"] = iso
    p["_date_sort"] = sort_key
    p["_date_display"] = display

# ---------- Canonicalize company for pages (already done upstream, but double check) ----------
CANON = {
    "X Corp (Grok host platform)": "xAI",
    "xAI / X Corp (joint accord)": "xAI",
    "Meta / X / others (joint accord)": "Meta",
}
for p in pages:
    c = p.get("Company")
    p["Company"] = CANON.get(c, c)

# ---------- Page-type bucketing (the raw column has 50+ unique free-text values) ----------
def bucket_page_type(raw):
    s = (raw or "").lower()
    if "ad " in s or s.startswith("ad") or "advertis" in s:
        return "Ad Policy"
    if "press" in s:
        return "Press"
    if "help" in s or "troubleshoot" in s or "support" in s or "faq" in s:
        return "Help Center"
    if "trust" in s:
        return "Trust Center"
    if "legal" in s or "usage policy" in s or "terms" in s or "code of conduct" in s or "acceptable use" in s or "community standard" in s or "community guideline" in s:
        return "Legal / Policy"
    if "model spec" in s or "model card" in s or "technical" in s or "repo" in s:
        return "Technical Spec"
    if "transparency" in s:
        return "Transparency Report"
    if "accord" in s:
        return "Industry Accord"
    if "product" in s:
        return "Product Page"
    if "blog" in s:
        return "Blog Post"
    return "Other"


for p in pages:
    p["_page_type_bucket"] = bucket_page_type(p.get("Page Type"))

# ---------- Status normalization for filtering/coloring ----------
STATUS_COLORS = {"Yes": "#1B7A4A", "Partial": "#B8860B", "No": "#B4232D"}
for c in companies:
    status = (c.get("Dedicated Election Policy?") or "").strip()
    c["_status_color"] = STATUS_COLORS.get(status, "#6B7280")

# ---------- Illustrative 0-4 dimension scores for the radar/matrix comparison ----------
# NOT an independent numeric measurement — a manually reasoned translation of the audit's
# qualitative findings into five comparable axes, for visualization only. A score of 2 on
# "Political Ads Controls" for a company that isn't an ad platform reflects genuine N/A
# (neutral), not a penalty; a score of 0 reflects an actual gap ("no policy found" with no
# N/A justification offered). See Methodology section in the UI for full disclosure.
DIMENSION_SCORES = {
    "Anthropic": {"policy_clarity": 4, "ads_controls": 2, "ai_labeling": 1, "authoritative_sourcing": 2, "enforcement_evidence": 4},
    "Google":    {"policy_clarity": 4, "ads_controls": 4, "ai_labeling": 4, "authoritative_sourcing": 4, "enforcement_evidence": 3},
    "OpenAI":    {"policy_clarity": 4, "ads_controls": 4, "ai_labeling": 4, "authoritative_sourcing": 4, "enforcement_evidence": 3},
    "xAI":       {"policy_clarity": 0, "ads_controls": 0, "ai_labeling": 0, "authoritative_sourcing": 0, "enforcement_evidence": 0},
    "Meta":      {"policy_clarity": 2, "ads_controls": 4, "ai_labeling": 3, "authoritative_sourcing": 1, "enforcement_evidence": 1},
    "Microsoft": {"policy_clarity": 2, "ads_controls": 2, "ai_labeling": 0, "authoritative_sourcing": 3, "enforcement_evidence": 0},
    "Perplexity": {"policy_clarity": 2, "ads_controls": 0, "ai_labeling": 0, "authoritative_sourcing": 4, "enforcement_evidence": 0},
}
for c in companies:
    c["_scores"] = DIMENSION_SCORES.get(c["Company"], {})

payload = {
    "generated": datetime.now().strftime("%Y-%m-%d"),
    "companies": companies,
    "pages": pages,
    "score_dimensions": [
        {"key": "policy_clarity", "label": "Policy Clarity"},
        {"key": "ads_controls", "label": "Political Ads Controls"},
        {"key": "ai_labeling", "label": "AI Content Labeling"},
        {"key": "authoritative_sourcing", "label": "Authoritative Sourcing"},
        {"key": "enforcement_evidence", "label": "Enforcement Evidence"},
    ],
}

with open(OUT, "w") as f:
    json.dump(payload, f, indent=2, default=str)

print(f"Wrote {OUT}")
