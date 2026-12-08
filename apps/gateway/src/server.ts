/**
 * FIXTRACE data gateway.
 *
 *   GATEWAY_MODE=sim     (default) every client gets its own simulator
 *   GATEWAY_MODE=elm327  poll a real vehicle through an ELM327 WiFi/TCP adapter
 *
 * Endpoints (CORS enabled):
 *   GET  /api/health                       -> { ok, mode, connected }
 *   GET  /api/scenarios                    -> simulator scenarios
 *   GET  /api/snapshot?scenario=&odometer=&unit=
 *   GET  /api/stream?scenario=&odometer=&unit=&interval=   (Server-Sent Events)
 */
import http from "node:http";
import { Elm327Client } from "./elm327";
import { SCENARIOS, ObdSimulator, type Scenario } from "./simulator";
import { summarizeReading, type ObdReading } from "./obd";

const PORT = Number(process.env.GATEWAY_PORT ?? 8787);
const MODE = (process.env.GATEWAY_MODE ?? "sim") as "sim" | "elm327";
const ELM_HOST = process.env.ELM327_HOST ?? "192.168.0.10";
const ELM_PORT = Number(process.env.ELM327_PORT ?? 35000);
const ELM_UNIT = (process.env.ELM327_UNIT ?? "km") as "km" | "hours";

let elm: Elm327Client | undefined;
let elmLatest: ObdReading | undefined;
let elmError = "";
const elmSubscribers = new Set<(r: ObdReading) => void>();

async function startElm() {
  elm = new Elm327Client({ host: ELM_HOST, port: ELM_PORT, usageUnit: ELM_UNIT });
  try {
    await elm.connect();
    elmError = "";
    console.log(`[gateway] connected to ELM327 at ${ELM_HOST}:${ELM_PORT}`);
    for (;;) {
      elmLatest = await elm.read();
      elmSubscribers.forEach((fn) => fn(elmLatest!));
      await new Promise((r) => setTimeout(r, 1_000));
    }
  } catch (e) {
    elmError = (e as Error).message;
    console.error(`[gateway] ELM327 error: ${elmError}; retrying in 5s`);
    elm.close();
    setTimeout(startElm, 5_000);
  }
}

function simFromQuery(url: URL) {
  const scenario = url.searchParams.get("scenario") as Scenario | null;
  const odometer = Number(url.searchParams.get("odometer") ?? "");
  const unit = url.searchParams.get("unit") === "hours" ? "hours" : "km";
  return new ObdSimulator({
    scenario: scenario && scenario in SCENARIOS ? scenario : "healthy",
    odometer: Number.isFinite(odometer) && odometer > 0 ? odometer : undefined,
    usageUnit: unit,
    seed: Date.now() % 100_000,
    timeScale: Number(url.searchParams.get("timeScale") ?? 1) || 1,
  });
}

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  switch (url.pathname) {
    case "/api/health":
      return send(res, 200, {
        ok: true,
        mode: MODE,
        connected: MODE === "sim" ? true : !!elmLatest && !elmError,
        error: elmError || undefined,
      });
    case "/api/scenarios":
      return send(res, 200, SCENARIOS);
    case "/api/snapshot": {
      if (MODE === "elm327") {
        return elmLatest ? send(res, 200, { ...elmLatest, summary: summarizeReading(elmLatest) }) : send(res, 503, { error: elmError || "no data yet" });
      }
      const sim = simFromQuery(url);
      let r = sim.tick();
      for (let i = 0; i < 10; i++) r = sim.tick();
      return send(res, 200, { ...r, summary: summarizeReading(r) });
    }
    case "/api/stream": {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      const emit = (r: ObdReading) => res.write(`data: ${JSON.stringify(r)}\n\n`);
      if (MODE === "elm327") {
        elmSubscribers.add(emit);
        if (elmLatest) emit(elmLatest);
        req.on("close", () => elmSubscribers.delete(emit));
        return;
      }
      const sim = simFromQuery(url);
      const interval = Math.max(250, Number(url.searchParams.get("interval") ?? 1000));
      emit(sim.tick(interval / 1000));
      const timer = setInterval(() => emit(sim.tick(interval / 1000)), interval);
      req.on("close", () => clearInterval(timer));
      return;
    }
    default:
      return send(res, 404, { error: "not found" });
  }
});

server.listen(PORT, () => {
  console.log(`[gateway] FIXTRACE gateway (${MODE}) on http://localhost:${PORT}`);
  console.log(`[gateway] stream: http://localhost:${PORT}/api/stream?scenario=egr_fault`);
  if (MODE === "elm327") void startElm();
});
