# Known limitations

**L1. A passport is not proof of title, roadworthiness, true mileage or completed work.** It
records signed claims and the owner's reviews. A confirmed record means the current owner agreed
with it, and nothing more.

**L2. Registration is open.** Anyone can create a passport for any machine, so duplicates are
possible. The identifier commitment lets the owner prove a VIN or serial matches, but it cannot
stop a second passport.

**L3. Meter readings are typed in.** Flags catch decreases and impossible dates. They cannot catch
a consistent lie or a tampered instrument cluster.

**L4. The browser trusts its RPC endpoint** for query results. It validates their shape, not
their truth.

**L5. Testnet only.** `onyx-1` is a test network. Its state can be reset, and its tokens have no
value. See [retention-plan.md](retention-plan.md).

**L6. Diagnostics coverage is small and rule-based.** There are 13 OBD-II codes, plus 5 J1939 SPNs
with the standard FMI table. Everything else returns "Unknown". Explanations are general
information, not a repair instruction or a safety assessment.

**L7. No live hardware link.** The gateway decodes **saved** ELM327 mode 03 captures and generates
labelled simulated reports. It never opens a serial or Wi-Fi adapter or sends CAN frames.

**L8. Evidence files are not stored.** Only their SHA-256 digest is on chain. If the owner loses
the file, it cannot be recovered, though the record remains.

**L9. Losing the disclosure card loses the salt.** The identifier commitment can then no longer be
demonstrated.

**L10. One wallet.** Writing requires the Adena browser extension. Reading and verification need no
wallet.

**L11. Transaction explorer links** appear only when `VITE_TX_EXPLORER_TEMPLATE` has been set to a
template the deployer has checked. Otherwise the app shows the hash and block height, and links to
the realm's gnoweb page.

**L12. History pages.** The app loads up to 2,000 events per asset (the realm's cap) in pages of
50. gnoweb's `Render` shows the latest 20.

**L13. Ollama in a hosted site.** The browser calls `localhost:11434` directly. A site served over
HTTPS from another origin needs `OLLAMA_ORIGINS`, and some browsers block calls from a public site
to a private network.

**L14. Upgrades.** A deployed Gno package cannot be changed in place. A new version needs a new
path, and data does not migrate automatically.
