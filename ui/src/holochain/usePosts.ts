import { useCallback, useEffect, useState } from "react";
import { useHolochain } from "./HolochainContext";
import {
  type CreatePostInput,
  type OfferQueryInput,
  type OfferSummary,
  KIND_NEED,
  KIND_OFFER,
} from "./types";

export function usePosts(neighborhoodRootHash?: Uint8Array | null) {
  const { callZome, isConnected, rememberDemoOwnPost } = useHolochain();
  const [posts, setPosts] = useState<OfferSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getAllPosts = useCallback(async () => {
    if (!isConnected) {
      setPosts([]);
      return [];
    }
    setLoading(true);
    setError(null);
    try {
      const query: OfferQueryInput = {
        neighborhood_root_hash: neighborhoodRootHash ?? null,
      };
      const next = await callZome<OfferSummary[]>("list_offer_summaries_all_scoped", query);
      setPosts(next);
      return next;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [callZome, isConnected, neighborhoodRootHash]);

  const getPost = useCallback(
    async (hash: Uint8Array) =>
      callZome<OfferSummary | null>("get_offer_latest", hash),
    [callZome],
  );

  const createPost = useCallback(
    async (input: CreatePostInput) => {
      const createdRoot = await callZome<Uint8Array>("create_offer_or_need", input);
      rememberDemoOwnPost(createdRoot);
      await getAllPosts();
      return createdRoot;
    },
    [callZome, getAllPosts, rememberDemoOwnPost],
  );

  const toggleHelpInterest = useCallback(
    async (offerRootHash: Uint8Array) => {
      const summary = await callZome<{
        count: number;
        mine: boolean;
      }>("toggle_help_interest", offerRootHash);
      await getAllPosts();
      return summary;
    },
    [callZome, getAllPosts],
  );

  useEffect(() => {
    if (!isConnected) return;
    void getAllPosts();
  }, [getAllPosts, isConnected]);

  return {
    posts,
    loading,
    error,
    refresh: getAllPosts,
    createPost,
    toggleHelpInterest,
    getAllPosts,
    getPost,
    kinds: { offer: KIND_OFFER, need: KIND_NEED },
  };
}
