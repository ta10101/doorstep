import { useCallback } from "react";
import { useHolochain } from "./HolochainContext";
import { type AttestationSummary, type CreateAttestationInput } from "./types";

export function useAttestations() {
  const { callZome } = useHolochain();

  const createAttestation = useCallback(
    async (input: CreateAttestationInput) =>
      callZome<Uint8Array>("create_attestation", input),
    [callZome],
  );

  const listAttestations = useCallback(
    async (offerRootHash: Uint8Array) =>
      callZome<AttestationSummary[]>("list_attestation_summaries", offerRootHash),
    [callZome],
  );

  return {
    createAttestation,
    listAttestations,
  };
}
