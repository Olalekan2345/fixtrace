# Demo script and recording checklist

Length: about 4 minutes. Everything shown is real: a deployed realm, real Adena signatures and real
block heights. No step uses invented data, and simulated reports are shown with their
**Simulated data** label.

## Before recording

- [ ] Realm deployed and `scripts/smoke.sh <realm> <rpc>` passes. Paste the output into the release report.
- [ ] Web app deployed with that realm path. The landing page shows "Read from onyx-1 just now: …".
- [ ] Two Adena accounts on `onyx-1`, both funded from the faucet: **Owner** and **Technician**. A third, **Buyer**, is optional.
- [ ] Browser profile with only Adena. Close tabs that show personal data. Zoom 110%.
- [ ] `samples/vehicle-obd-simulated.json` ready to upload.
- [ ] A dummy VIN that belongs to no real vehicle, e.g. `TESTVIN0000000001`.
- [ ] Screen recorder at 1080p, microphone checked. Notifications off.

## Script

| Time | Screen | Say |
|---|---|---|
| 0:00 | Landing page | "FIXTRACE keeps a machine's service history on Gno.land. The counts here are read live from the realm." |
| 0:15 | Connect Adena (Owner) → Register | "I register a pickup. The VIN never goes on chain, only a salted commitment. I keep the salt on this disclosure card." Download the card, then **Sign and register**. |
| 0:50 | Signature → "Submitted" → "Confirmed on-chain" | "The app shows confirmed only after it reads the new passport back from the chain, not when the wallet returns a hash." |
| 1:05 | Permissions tab → grant Technician | "I authorise my mechanic's wallet." |
| 1:20 | Switch Adena to Technician → Work queue → Service record | Enter "Brake pads replaced", the meter and an evidence file. "The invoice is hashed in my browser. Only the digest is stored." |
| 1:55 | History | "It is marked awaiting owner review." |
| 2:05 | Switch to Owner → Review → Dispute without reason | Show the error "Explain why you dispute this record", then **Confirm** instead. |
| 2:25 | Import → simulated sample | "This report is simulated, and it says so on the record. P0171 and P0442 are explained by rules, not AI. A manufacturer code would stay Unknown." |
| 2:55 | Transfer → Buyer accepts (or show the offer) | "When ownership changes, every technician grant ends automatically." |
| 3:20 | Open `/verify/<id>` in a private window | "A buyer needs no wallet. They scan the QR code and can check the invoice file against the recorded digest." Drop the file: **Evidence matches**. |
| 3:45 | Realm render on gnoweb | "The same data is in the realm's own render." |
| 3:55 | Closing line | "A passport shows who signed what and whether the owner agreed. It is not a title or a roadworthiness certificate." |

## After recording

- [ ] Note the asset ID, transaction hashes and heights shown, and add them to the release report.
- [ ] Check the video shows no mnemonic, password, private key or personal data.
- [ ] Upload without background music you do not have the rights to. Put the link in the submission.
