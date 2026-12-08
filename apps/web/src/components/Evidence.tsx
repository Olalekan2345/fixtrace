import { useId, useState } from "react";
import { FileCheck2, FileX2, Upload } from "lucide-react";
import { identifierCommitment, LIMITS, normalizeIdentifier, sha256Hex, type VerifyResult } from "@fixtrace/shared";
import { Digest, Notice } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import type { Reader } from "@/lib/chain/reader";

async function hashFile(file: File): Promise<string> {
  if (file.size > LIMITS.maxEvidenceBytes) throw new Error(`File is larger than ${LIMITS.maxEvidenceBytes / 1024 / 1024} MB`);
  return sha256Hex(new Uint8Array(await file.arrayBuffer()));
}

/**
 * Hashes a local file in the browser. The file never leaves the device; only
 * the 64-character digest is used.
 */
export function EvidencePicker({ value, onChange }: { value: string; onChange: (digest: string, fileName?: string) => void }) {
  const id = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Evidence file (optional)</Label>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border bg-card px-3 text-sm hover:bg-muted">
          <Upload className="size-4" /> {busy ? "Hashing…" : "Choose file"}
          <input
            id={id}
            type="file"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              setError("");
              if (!f) return;
              setBusy(true);
              try {
                const d = await hashFile(f);
                setName(f.name);
                onChange(d, f.name);
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
                e.target.value = "";
              }
            }}
          />
        </label>
        {value && (
          <>
            <span className="text-xs text-muted-foreground">{name}</span>
            <Digest value={value} />
            <Button type="button" variant="ghost" size="sm" onClick={() => (setName(""), onChange(""))}>
              Remove
            </Button>
          </>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Hashed with SHA-256 in your browser. Only the digest goes on-chain; keep the file yourself. Do not use files with personal data you are not
        allowed to share later.
      </p>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Compares a local file with the digest recorded for an event. */
export function EvidenceCheck({ reader, assetId, eventId, recorded }: { reader: Reader; assetId: string; eventId: string; recorded: string }) {
  const id = useId();
  const [result, setResult] = useState<{ local: string; chain: VerifyResult } | null>(null);
  const [error, setError] = useState("");
  if (!recorded) return <p className="text-xs text-muted-foreground">No evidence digest was recorded for this entry.</p>;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted">
        <Upload className="size-3.5" /> Check a file against this record
      </label>
      <input
        id={id}
        type="file"
        className="sr-only"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          setError("");
          setResult(null);
          if (!f) return;
          try {
            const local = await hashFile(f);
            const chain = await reader.verifyRecord(assetId, eventId, local);
            setResult({ local, chain });
          } catch (err) {
            setError((err as Error).message);
          } finally {
            e.target.value = "";
          }
        }}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
      {result &&
        (result.chain.evidenceMatches ? (
          <Notice tone="success">
            <span className="inline-flex items-center gap-1 font-medium">
              <FileCheck2 className="size-4" /> Evidence matches
            </span>{" "}
            This file is byte-for-byte the one whose digest was recorded. It does not prove the work described took place.
          </Notice>
        ) : (
          <Notice tone="danger">
            <span className="inline-flex items-center gap-1 font-medium">
              <FileX2 className="size-4" /> Evidence does not match
            </span>{" "}
            Local digest <code className="font-mono text-xs">{result.local.slice(0, 16)}…</code> differs from the recorded one. Even a re-saved or
            re-exported copy changes the digest.
          </Notice>
        ))}
    </div>
  );
}

/** Lets someone the owner disclosed VIN/serial + salt to check the on-chain commitment. */
export function IdentifierCheck({ commitment }: { commitment: string }) {
  const [identifier, setIdentifier] = useState("");
  const [salt, setSalt] = useState("");
  const [result, setResult] = useState<"match" | "nomatch" | null>(null);
  const [error, setError] = useState("");
  if (!commitment) return <p className="text-sm text-muted-foreground">The owner did not record an identifier commitment for this passport.</p>;
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        setResult(null);
        try {
          const c = await identifierCommitment(identifier, salt.trim().toLowerCase());
          setResult(c === commitment ? "match" : "nomatch");
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <p className="text-sm text-muted-foreground">
        If the owner shared the VIN or serial number and its salt with you, check them here. The check runs in your browser; nothing is sent.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="idc-id">VIN or serial number</Label>
          <Input id="idc-id" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="off" required />
          {identifier && <p className="text-xs text-muted-foreground">Normalised: {normalizeIdentifier(identifier)}</p>}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="idc-salt">Salt (from the owner's disclosure card)</Label>
          <Input id="idc-salt" value={salt} onChange={(e) => setSalt(e.target.value)} autoComplete="off" className="font-mono" required />
        </div>
      </div>
      <div>
        <Button type="submit" variant="outline" size="sm">
          Check identifier
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {result === "match" && <Notice tone="success">The identifier and salt match the commitment recorded at registration.</Notice>}
      {result === "nomatch" && <Notice tone="danger">They do not match the recorded commitment. Check for typos, or ask the owner for the disclosure card.</Notice>}
    </form>
  );
}
