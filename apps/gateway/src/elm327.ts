/**
 * ELM327 client over TCP (WiFi OBD-II adapters, usually 192.168.0.10:35000).
 * Also works with a USB/Bluetooth adapter exposed through a serial-to-TCP
 * bridge (e.g. `socat TCP-LISTEN:35000,fork /dev/rfcomm0,raw`).
 */
import net from "node:net";
import { PIDS, parseMode03Response, parsePidResponse, type ObdReading, type PidCode } from "./obd";

export interface Elm327Options {
  host: string;
  port: number;
  usageUnit?: "km" | "hours";
  /** Fallback odometer if the vehicle does not support PID A6. */
  odometer?: number;
  timeoutMs?: number;
}

export class Elm327Client {
  private socket?: net.Socket;
  private buffer = "";
  private waiter?: { resolve: (s: string) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };
  private queue: Promise<unknown> = Promise.resolve();
  private supportsOdometer = true;

  constructor(private opts: Elm327Options) {}

  async connect(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const socket = net.createConnection({ host: this.opts.host, port: this.opts.port }, () => resolve());
      socket.setEncoding("ascii");
      socket.on("data", (chunk: string) => this.onData(chunk));
      socket.on("error", (err) => {
        reject(err);
        this.waiter?.reject(err);
      });
      socket.on("close", () => this.waiter?.reject(new Error("ELM327 connection closed")));
      this.socket = socket;
    });
    for (const cmd of ["ATZ", "ATE0", "ATL0", "ATS0", "ATH0", "ATSP0"]) await this.send(cmd, 5_000);
    // First real request triggers protocol auto-detection; allow it time.
    await this.send("0100", 10_000).catch(() => "");
  }

  close() {
    this.socket?.destroy();
  }

  private onData(chunk: string) {
    this.buffer += chunk;
    const end = this.buffer.indexOf(">");
    if (end >= 0 && this.waiter) {
      const text = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 1);
      clearTimeout(this.waiter.timer);
      const w = this.waiter;
      this.waiter = undefined;
      w.resolve(text.replace(/SEARCHING\.\.\./g, "").trim());
    }
  }

  /** Sends one command and resolves with the adapter's reply (up to the '>' prompt). */
  send(cmd: string, timeoutMs = this.opts.timeoutMs ?? 3_000): Promise<string> {
    const run = () =>
      new Promise<string>((resolve, reject) => {
        if (!this.socket) return reject(new Error("not connected"));
        const timer = setTimeout(() => {
          this.waiter = undefined;
          reject(new Error(`ELM327 timeout on ${cmd}`));
        }, timeoutMs);
        this.waiter = { resolve, reject, timer };
        this.socket.write(`${cmd}\r`);
      });
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => undefined);
    return p;
  }

  async readPid(pid: PidCode): Promise<number | null> {
    const raw = await this.send(`01${pid}`).catch(() => "");
    if (/NO DATA|ERROR|\?/.test(raw)) return null;
    const bytes = parsePidResponse(raw, pid);
    return bytes ? PIDS[pid].decode(bytes) : null;
  }

  async readDtcs(): Promise<string[]> {
    const raw = await this.send("03", 5_000).catch(() => "");
    return /NO DATA/.test(raw) ? [] : parseMode03Response(raw);
  }

  async read(): Promise<ObdReading> {
    const v = async (pid: PidCode, fallback: number) => (await this.readPid(pid)) ?? fallback;
    let odometer = this.opts.odometer ?? 0;
    if (this.supportsOdometer) {
      const odo = await this.readPid("A6");
      if (odo === null) this.supportsOdometer = false;
      else odometer = odo;
    }
    return {
      timestamp: Date.now(),
      source: "elm327",
      rpm: await v("0C", 0),
      speed: await v("0D", 0),
      coolantTemp: await v("05", 0),
      intakeTemp: await v("0F", 0),
      engineLoad: await v("04", 0),
      throttle: await v("11", 0),
      maf: await v("10", 0),
      fuelLevel: await v("2F", 0),
      batteryVoltage: await v("42", 0),
      odometer,
      usageUnit: this.opts.usageUnit ?? "km",
      dtcs: await this.readDtcs(),
    };
  }
}
