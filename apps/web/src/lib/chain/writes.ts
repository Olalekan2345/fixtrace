/**
 * Builders for realm write calls. Each returns the exact MsgCall function
 * name and string arguments (in the realm's parameter order) plus a read-back
 * check used to confirm the write.
 *
 * Signatures (realms/fixtrace/fixtrace.gno):
 *   RegisterAsset(id, category, make, model, year, meterUnit, meter, identifierCommitment)
 *   GrantTechnician(assetId, technician)
 *   RevokeTechnician(assetId, technician, reason)
 *   SubmitService(assetId, eventId, serviceType, meter, occurredAt, summary, evidenceHash)
 *   SubmitDiagnostic(assetId, eventId, meter, codes, evidenceHash, sourceType)
 *   ReviewService(assetId, eventId, decision, reason)
 *   SubmitCorrection(assetId, eventId, correctionType, targetEventId, meter, summary, evidenceHash)
 *   ProposeTransfer(assetId, recipient) / CancelTransfer(assetId) / AcceptTransfer(assetId)
 */
import {
  newAssetId,
  newEventId,
  type CorrectionInput,
  type DiagnosticInput,
  type RegisterInput,
  type ReviewDecision,
  type ServiceInput,
} from "@fixtrace/shared";
import type { Reader } from "./reader";
import type { TxRequest } from "./tx";

export interface Write extends TxRequest {
  /** ID the UI navigates to or highlights after confirmation. */
  id: string;
}

export function registerAsset(r: Reader, input: RegisterInput, id = newAssetId()): Write {
  return {
    id,
    func: "RegisterAsset",
    args: [id, input.category, input.make, input.model, String(input.year), input.meterUnit, String(input.meter), input.identifierCommitment],
    confirm: async () => (await r.getAsset(id)) !== null,
  };
}

export function submitService(r: Reader, assetId: string, input: ServiceInput, eventId = newEventId()): Write {
  return {
    id: eventId,
    func: "SubmitService",
    args: [assetId, eventId, input.serviceType, String(input.meter), String(input.occurredAt), input.summary, input.evidenceHash],
    confirm: async () => (await r.getEvent(eventId)) !== null,
  };
}

export function submitDiagnostic(r: Reader, assetId: string, input: DiagnosticInput, eventId = newEventId()): Write {
  return {
    id: eventId,
    func: "SubmitDiagnostic",
    args: [assetId, eventId, String(input.meter), input.codes.join(","), input.evidenceHash, input.sourceType],
    confirm: async () => (await r.getEvent(eventId)) !== null,
  };
}

export function submitCorrection(r: Reader, assetId: string, input: CorrectionInput, eventId = newEventId()): Write {
  return {
    id: eventId,
    func: "SubmitCorrection",
    args: [
      assetId,
      eventId,
      input.correctionType,
      input.correctionType === "supersede" ? input.targetEventId : "",
      String(input.meter),
      input.summary,
      input.evidenceHash,
    ],
    confirm: async () => (await r.getEvent(eventId)) !== null,
  };
}

/** Confirmed when the target's latest review is new and carries this decision. */
export function reviewService(r: Reader, assetId: string, eventId: string, decision: ReviewDecision, reason: string, previousReviewId: string): Write {
  return {
    id: eventId,
    func: "ReviewService",
    args: [assetId, eventId, decision, reason],
    confirm: async () => {
      const e = await r.getEvent(eventId);
      return !!e && e.latestReviewId !== "" && e.latestReviewId !== previousReviewId && e.reviewState === decision;
    },
  };
}

export function grantTechnician(r: Reader, assetId: string, technician: string): Write {
  return {
    id: assetId,
    func: "GrantTechnician",
    args: [assetId, technician],
    confirm: async () => !!(await r.getPermissions(assetId))?.grants.some((g) => g.active && g.technician === technician),
  };
}

export function revokeTechnician(r: Reader, assetId: string, technician: string, reason: string): Write {
  return {
    id: assetId,
    func: "RevokeTechnician",
    args: [assetId, technician, reason],
    confirm: async () => {
      const p = await r.getPermissions(assetId);
      return !!p && !p.grants.some((g) => g.active && g.technician === technician);
    },
  };
}

export function proposeTransfer(r: Reader, assetId: string, recipient: string): Write {
  return {
    id: assetId,
    func: "ProposeTransfer",
    args: [assetId, recipient],
    confirm: async () => (await r.getTransfer(assetId))?.recipient === recipient,
  };
}

export function cancelTransfer(r: Reader, assetId: string): Write {
  return { id: assetId, func: "CancelTransfer", args: [assetId], confirm: async () => (await r.getTransfer(assetId)) === null };
}

export function acceptTransfer(r: Reader, assetId: string, me: string): Write {
  return { id: assetId, func: "AcceptTransfer", args: [assetId], confirm: async () => (await r.getAsset(assetId))?.owner === me };
}
