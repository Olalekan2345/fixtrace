/**
 * Demo backend: the shared ledger (identical rules to the realm) persisted in
 * localStorage, seeded with a sample fleet. Lets anyone try every flow with
 * no wallet, tokens or deployed realm.
 */
import {
  addRecord,
  approveRecord,
  authorizeTechnician,
  buildSeedLedger,
  getRecords,
  listEmployers,
  listEquipment,
  listRecordsByAuthor,
  listTechnicians,
  logTelemetry,
  registerEquipment,
  rejectRecord,
  revokeTechnician,
  transferOwnership,
  type LedgerState,
  type TxResult,
} from "@fixtrace/shared";
import type { FixTraceClient } from "./types";

const KEY = "fixtrace.demo.ledger.v1";
let height = 1_000_000;

function load(): LedgerState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as LedgerState;
  } catch {
    /* fall through to seed */
  }
  const seeded = buildSeedLedger();
  localStorage.setItem(KEY, JSON.stringify(seeded));
  return seeded;
}

function save(s: LedgerState) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function resetDemoLedger() {
  localStorage.removeItem(KEY);
}

function fakeHash(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

const clone = <T,>(v: T): T => structuredClone(v);
const latency = () => new Promise((r) => setTimeout(r, 350 + Math.random() * 300));

async function tx(mutate: (s: LedgerState, now: number) => void): Promise<TxResult> {
  await latency();
  const s = load();
  mutate(s, Date.now());
  save(s);
  height += 1;
  return { hash: fakeHash(), height };
}

export class DemoClient implements FixTraceClient {
  readonly kind = "demo" as const;

  async listEquipment(owner?: string) {
    return clone(listEquipment(load(), owner));
  }
  async getEquipment(id: string) {
    return clone(load().equipment[id.trim().toUpperCase()] ?? null);
  }
  async getRecords(equipmentId: string) {
    return clone(getRecords(load(), equipmentId.trim().toUpperCase()));
  }
  async listRecordsByAuthor(author: string) {
    return clone(listRecordsByAuthor(load(), author));
  }
  async listTechnicians(owner: string) {
    return clone(listTechnicians(load(), owner));
  }
  async listEmployers(tech: string) {
    return clone(listEmployers(load(), tech));
  }

  async registerEquipment(caller: string, input: Parameters<FixTraceClient["registerEquipment"]>[1]) {
    let id = "";
    const res = await tx((s, now) => {
      id = registerEquipment(s, caller, input, now);
    });
    return { ...res, id };
  }
  addRecord(caller: string, input: Parameters<FixTraceClient["addRecord"]>[1]) {
    return tx((s, now) => void addRecord(s, caller, input, now));
  }
  approveRecord(caller: string, recordId: string) {
    return tx((s, now) => approveRecord(s, caller, recordId, now));
  }
  rejectRecord(caller: string, recordId: string, reason: string) {
    return tx((s, now) => rejectRecord(s, caller, recordId, reason, now));
  }
  transferOwnership(caller: string, equipmentId: string, newOwner: string) {
    return tx((s, now) => transferOwnership(s, caller, equipmentId, newOwner, now));
  }
  authorizeTechnician(caller: string, tech: string, name: string) {
    return tx((s, now) => authorizeTechnician(s, caller, tech, name, now));
  }
  revokeTechnician(caller: string, tech: string) {
    return tx((s) => revokeTechnician(s, caller, tech));
  }
  logTelemetry(caller: string, input: Parameters<FixTraceClient["logTelemetry"]>[1]) {
    return tx((s, now) => void logTelemetry(s, caller, input, now));
  }

  passportUrl() {
    return null;
  }
  txUrl() {
    return null;
  }
}
