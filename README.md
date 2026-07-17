# Civic AI Index — AI Company Election Policy Tracker

A structured, non-partisan audit of public-facing election and political-content policies
published by seven major consumer AI companies: **Google (Gemini), Anthropic (Claude),
OpenAI (ChatGPT), xAI (Grok), Meta AI, Microsoft Copilot, and Perplexity.**

The dataset spans **126 distinct pages** — blog posts, legal/usage policies, help-center
articles, trust-center disclosures, and press coverage — collected between 2018 and 2026,
searched using varied terminology ("election integrity," "election safeguards," "political
content policy," "voter information," "AI-generated political content," and more) rather
than stopping at the first policy page found per company.

**[Live findings →](#)** *(add your deployed URL here once hosted)*

## What's here

- **Timeline** — every dated page plotted by company and publish/update date, filterable
  and clickable for source-level detail.
- **Filtering** — by company, dedicated-policy status (Yes / Partial / No), page type, and
  free-text search, applied consistently across every view.
- **Qualitative comparison** — company cards, a side-by-side matrix, and a radar chart
  scoring five dimensions (policy clarity, political ad controls, AI content labeling,
  authoritative-source partnerships, and published enforcement evidence). **The radar score
  is an illustrative, manually-reasoned translation of the audit's qualitative findings —
  not an independently verified metric.** See `extract_data.py` for the full scoring
  rationale, and the in-app Methodology section for the underlying disclosure.
- **Full detail table** — all 126 source pages, sortable and linked back to their original URL.

## Running locally

No build step, no framework, no dependencies beyond Node (any recent version) for the
included static file server:

```bash
node server.js
# then open http://localhost:8743/
```

Any static file server works equally well (`python3 -m http.server`, `npx serve`, etc.) —
`server.js` is included only for convenience.

## Regenerating the dataset

`extract_data.py` reads the source-of-truth audit workbook (an Excel file combining a
company-level summary sheet with a 126-row page-level detail sheet) and writes
`data/data.json`, which the frontend fetches directly. Re-run it after updating the source
workbook:

```bash
python3 extract_data.py
```

## Methodology & limitations

Findings are self-reported and third-party claims as published by each company; this audit
does not independently verify enforcement outcomes through direct model testing. Several
primary pages (OpenAI, Microsoft, Meta, Perplexity) blocked automated fetches during
research and were corroborated via cached snippets, Wayback Machine snapshots, and
independent press coverage — flagged per-page in the dataset's confidence/notes field. Full
methodology, status-color legend, and sourcing notes are in the app's Methodology section.

## Credit

Prepared by Kate Barranco / Conscious Futures LLC, for the NCoC Civic AI Index. Audit date:
July 16, 2026. Independent, non-partisan research project — not affiliated with any company
audited here.
