# Property Verdict

Get a **GO, MAYBE or PASS** verdict on a rental property in seconds: monthly cash flow, cash needed to buy, DSCR, break-even price, and the best loan (FHA, 203(k), DSCR, hard money and more). Free.

Estimates only, not financial advice.

## What's in here

| File | What it is |
|---|---|
| `index.html` | The whole website in one file. This is what visitors see. It's built from the files below, so don't edit it by hand. |
| `template.html` | Page layout and wording. |
| `engine.js` | The deal math, ported line by line from the Excel duplex analysis model (v7). |
| `rent_table_ga.csv` | Rent estimates by Georgia ZIP code (based on HUD Small Area Fair Market Rents). |
| `build_site.py` | Rebuilds `index.html`: `python build_site.py` |
| `test/` | Checks `engine.js` against the Excel model on 98 real listings. |

## Notes

- Rent data covers Georgia ZIPs only. Elsewhere, enter the rent yourself.
- Waitlist sign-ups go to the "Property Verdict Waitlist" Google Form (see its Responses tab).
- Hosting: GitHub Pages (Settings > Pages > Deploy from branch `main`, folder `/`).
