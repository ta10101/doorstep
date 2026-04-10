import { useCallback } from "react";
import { useHolochain } from "./HolochainContext";
import {
  type AcceptanceSummary,
  type CreateResponseInput,
  type ThreadReplySummary,
} from "./types";

function isNonBlockingAcceptError(error: unknown): boolean {
  const messageText = error instanceof Error ? error.message : String(error);
  const lower = messageText.toLowerCase();
  return (
    lower.includes("already accepted") ||
    lower.includes("cannot accept your own offer")
  );
}

export function useResponses() {
  const { callZome } = useHolochain();

  const getResponsesForPost = useCallback(
    async (postHash: Uint8Array) => {
      const [acceptance, replies] = await Promise.all([
        callZome<AcceptanceSummary | null>("get_acceptance_summary", postHash),
        callZome<ThreadReplySummary[]>("list_thread_replies", postHash),
      ]);
      return { acceptance, replies };
    },
    [callZome],
  );

  const createResponse = useCallback(
    async (input: CreateResponseInput) => {
      const { offerRootHash, message, acceptIfOpen = true } = input;
      if (acceptIfOpen) {
        try {
          await callZome("accept_offer", offerRootHash);
        } catch (err) {
          if (!isNonBlockingAcceptError(err)) {
            throw err;
          }
        }
      }

      if (message?.trim()) {
        await callZome("create_thread_reply", {
          offer_root_hash: offerRootHash,
          body: message.trim(),
        });
      }
    },
    [callZome],
  );

  return {
    createResponse,
    getResponsesForPost,
  };
}
