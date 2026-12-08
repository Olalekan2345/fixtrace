# Sample files

All files here are **simulated or synthetic**. None was read from a real vehicle or generator.

| File | What it is |
|---|---|
| `vehicle-obd-simulated.json` / `.csv` | Simulated OBD-II report (`"simulated": true`), same data in both formats |
| `generator-j1939-simulated.json` | Simulated J1939 generator report (`"simulated": true`) |
| `elm327-capture-synthetic.txt` | Hand-written ELM327 "03" response, for testing the capture importer |

Regenerate (deterministic):

```bash
python gateway/fixtrace_gateway.py simulate --profile vehicle --asset-id SAMPLE-HILUX --meter 84210 --seed 4 --generated-at 2026-12-01T09:30:00Z --out samples/vehicle-obd-simulated.json
python gateway/fixtrace_gateway.py simulate --profile vehicle --asset-id SAMPLE-HILUX --meter 84210 --seed 4 --generated-at 2026-12-01T09:30:00Z --format csv --out samples/vehicle-obd-simulated.csv
python gateway/fixtrace_gateway.py simulate --profile generator --asset-id SAMPLE-GEN-01 --meter 1240 --seed 1 --generated-at 2026-12-02T14:00:00Z --out samples/generator-j1939-simulated.json
```

For your own passport, run `simulate` with your `FX-…` ID, or convert a real ELM327
capture with `python gateway/fixtrace_gateway.py elm327 capture.txt --asset-id FX-… --meter …`.
The app labels simulated reports "Simulated data" wherever they are shown.
