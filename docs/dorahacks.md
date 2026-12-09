# DoraHacks submission text

**Name:** FIXTRACE

**One-liner:** Append-only service and diagnostic history for vehicles and generators, readable by
anyone and written only by the owner and the technicians they authorise. Built as a Gno.land realm.

## Problem
Used vehicles and generators change hands with paper service books that are easy to fake, lose or
"top up". Buyers can't tell which entries a real workshop wrote, whether the owner agreed with
them, or whether the meter went backwards.

## What FIXTRACE does
- **Passport per machine** with a public link and QR code. Reading needs no wallet.
- **Signed records**: owners and authorised technicians add service and diagnostic records.
  Technician records stay *awaiting owner review* until the owner confirms them or disputes them
  with a reason.
- **Append-only corrections**: records are superseded, never edited. A meter replacement is recorded
  as its own owner event.
- **Write-time flags** from the realm: meter decrease, future date, date before the model year,
  reused evidence.
- **Ownership transfer** with an offer and an acceptance. All technician grants end on transfer.
- **Evidence without disclosure**: files are hashed in the browser, and only SHA-256 goes on chain.
  A VIN can be bound as a salted commitment that the owner proves on request.
- **Rule-based diagnostics** for common OBD-II and J1939 codes. Unknown and manufacturer-specific
  codes return "Unknown". An optional local Ollama can rephrase an explanation, off by default and
  validated.
- **Python gateway** (standard library only) that creates clearly labelled simulated reports and
  converts saved ELM327 captures.

## Why Gno.land
The realm is the whole backend. Its permissions, history and `Render` view are public Gno code that
anyone can read, and the web app is a static client of it. Crossing functions with the
`IsUser` caller check stop other realms from writing on a user's behalf.

## What it does not claim
A passport shows who signed what, when, and whether the owner agreed. It is not proof of title,
roadworthiness, true mileage, or that work physically happened.

## Links
- Repository: https://github.com/Olalekan2345/fixtrace
- Web app: https://fixtrace-gamma.vercel.app
- Realm on onyx-1: `gno.land/r/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fixtrace`, gnoweb: https://onyx.testnets.gno.land/r/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fixtrace
- Deployment transactions (GnoScan): realm https://gnoscan.io/transactions/details?txhash=okhzgFzizID8a9YSslcZ8YwctVl3XBiM2qucqAjjpAc%3D&chainId=onyx-1 · proof package https://gnoscan.io/transactions/details?txhash=3Nw5j6inFqjqwrqe5pjqJxGJqQa%2BUq52BStXiYLuaaE%3D&chainId=onyx-1
- Demo video: [add the link after recording]

## Built with
Gno v1.8.1, Adena, React and Vite, zod, Playwright, Python 3 standard library.
