# ARCH CODE ANALYZER

**Full-set code & QA/QC review for architectural drawing sets.** Upload a multi-sheet PDF and every sheet is checked for code and coordination issues. Each finding is pinned to its sheet and location, with a code citation where one applies. Everything runs in the browser, so drawings never leave your device.

| Module | Primary focus | Key capabilities |
| --- | --- | --- |
| Code & life-safety review | IBC / ADA egress & accessibility | Reads dimension callouts and notes on every sheet: risers, treads, handrails, guards, headroom, corridor and door clear widths, ramp slopes and toilet-room clearances. Flags values outside model-code limits and cites the section (IBC 2021, 2010 ADA Standards). Also checks stated occupant loads against exits provided and egress width. |
| Plumbing fixture counts | Required vs. provided | Calculates minimum fixtures from occupancy and occupant load (IBC Table 2902.1 / IPC Table 403.1) and checks the fixture tables shown in the set. |
| Cross-sheet coordination | Issued 2D PDF set QA/QC | Checks every sheet reference against the set and the drawing index, finds duplicate and missing sheets, and highlights each issue on the sheet. |
| Keynotes & schedules | Keynote / schedule mismatches | Finds keynote tags with no legend entry, unused legend entries, keynotes described differently on different sheets, door marks missing from the plans, and undefined hardware sets. |
| Title block QA | Title block errors | Finds missing or duplicate sheet numbers, titles that don't match the index, inconsistent project numbers and issue dates, and plans with no scale. |
| Firm standards | Your office checklist | Runs your own rules (required notes, prohibited terms) plus placeholder text, spelling and terminology-consistency checks. |

## Workflow

1. **Set Review → Upload.** The PDF is read page by page and the review runs automatically.
2. **Issue register.** Filter by severity, category or text. Choose **Show on sheet** to see the finding outlined on the drawing.
3. **Specifications (optional).** Upload the project manual PDF. Spec sections referenced on the drawings but missing from the manual are flagged.
4. **AI sheet review (optional).** Claude reads each sheet image and its text and checks it against model codes (egress, accessibility, fire ratings, structural and MEP), the uploaded spec sections, and the rest of the set. It places revision clouds on what it finds. This needs your own backend, see [`backend/README.md`](backend/README.md). Each sheet is one billed API request.
5. **Mark up & export.** Drag a box on the sheet for a revision cloud or click for a numbered tag. Every markup can be edited, moved or deleted. **Export combined marked-up PDF** produces one PDF: issue-log pages first, then every sheet with its clouds and notes. A CSV issue log is also available.

Code worksheets for occupant load, egress (with IBC reference values), plumbing fixtures, and area & height are under their own tabs. An optional title-block redaction tool creates an anonymized copy before sharing.

## Limits

Checks read the PDF's text layer, not drawing geometry, so the review can miss issues and can flag false positives. Scanned pages need OCR first. The AI review is a first pass: it can be wrong, and it does not use any commercial code database (such as UpCodes); it relies on the model's knowledge of the model codes and on the spec text you upload. Citations refer to the model codes. Check every finding against the adopted code edition and local amendments (for example, the 2022 NYC Construction Codes).
