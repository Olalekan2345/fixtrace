import type {
  AddRecordInput,
  Equipment,
  LogTelemetryInput,
  RegisterEquipmentInput,
  ServiceRecord,
  Technician,
  TxResult,
} from "@fixtrace/shared";

/**
 * One interface, two backends: the Gno.land realm (via RPC + Adena) and the
 * in-browser demo ledger. Pages only talk to this.
 */
export interface FixTraceClient {
  readonly kind: "demo" | "gno";

  listEquipment(owner?: string): Promise<Equipment[]>;
  getEquipment(id: string): Promise<Equipment | null>;
  getRecords(equipmentId: string): Promise<ServiceRecord[]>;
  listRecordsByAuthor(author: string): Promise<ServiceRecord[]>;
  listTechnicians(owner: string): Promise<Technician[]>;
  listEmployers(tech: string): Promise<Technician[]>;

  registerEquipment(caller: string, input: RegisterEquipmentInput): Promise<TxResult & { id: string }>;
  addRecord(caller: string, input: AddRecordInput): Promise<TxResult>;
  approveRecord(caller: string, recordId: string): Promise<TxResult>;
  rejectRecord(caller: string, recordId: string, reason: string): Promise<TxResult>;
  transferOwnership(caller: string, equipmentId: string, newOwner: string): Promise<TxResult>;
  authorizeTechnician(caller: string, tech: string, name: string): Promise<TxResult>;
  revokeTechnician(caller: string, tech: string): Promise<TxResult>;
  logTelemetry(caller: string, input: LogTelemetryInput): Promise<TxResult>;

  /** gnoweb link for the realm or a passport, if available. */
  passportUrl(equipmentId?: string): string | null;
  /** Explorer link for a transaction, if available. */
  txUrl(hash: string): string | null;
}
