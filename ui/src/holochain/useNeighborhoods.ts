import { useCallback, useEffect, useState } from "react";
import { useHolochain } from "./HolochainContext";
import { useAutoRefresh } from "./useAutoRefresh";
import {
  type CategoryPresetSummary,
  type CreateCategoryPresetInput,
  type CreateNeighborhoodInput,
  type NeighborhoodSummary,
  type UpdateCategoryPresetInput,
} from "./types";

export function useNeighborhoods(selectedNeighborhoodRoot?: Uint8Array | null) {
  const { callZome, isConnected } = useHolochain();
  const [neighborhoods, setNeighborhoods] = useState<NeighborhoodSummary[]>([]);
  const [categories, setCategories] = useState<CategoryPresetSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshNeighborhoods = useCallback(async () => {
    if (!isConnected) {
      setNeighborhoods([]);
      return [];
    }
    setLoading(true);
    setError(null);
    try {
      const next = await callZome<NeighborhoodSummary[]>("list_neighborhoods", null);
      setNeighborhoods(next);
      return next;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [callZome, isConnected]);

  const refreshCategories = useCallback(async () => {
    if (!isConnected || !selectedNeighborhoodRoot) {
      setCategories([]);
      return [];
    }
    try {
      const next = await callZome<CategoryPresetSummary[]>(
        "list_category_presets",
        selectedNeighborhoodRoot,
      );
      setCategories(next);
      return next;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      throw err;
    }
  }, [callZome, isConnected, selectedNeighborhoodRoot]);

  const autoRefresh = useCallback(async () => {
    setNeighborhoods(await callZome<NeighborhoodSummary[]>("list_neighborhoods", null));
    await refreshCategories();
  }, [callZome, refreshCategories]);
  useAutoRefresh(autoRefresh, isConnected);

  const createNeighborhood = useCallback(
    async (input: CreateNeighborhoodInput) => {
      const created = await callZome<Uint8Array>("create_neighborhood", input);
      await refreshNeighborhoods();
      return created;
    },
    [callZome, refreshNeighborhoods],
  );

  const joinNeighborhood = useCallback(
    async (join_code: string) => {
      const joined = await callZome<Uint8Array>("join_neighborhood_by_code", { join_code });
      await refreshNeighborhoods();
      return joined;
    },
    [callZome, refreshNeighborhoods],
  );

  const createCategoryPreset = useCallback(
    async (input: CreateCategoryPresetInput) => {
      const created = await callZome<Uint8Array>("create_category_preset", input);
      await refreshCategories();
      return created;
    },
    [callZome, refreshCategories],
  );

  const updateCategoryPreset = useCallback(
    async (input: UpdateCategoryPresetInput) => {
      const updated = await callZome<Uint8Array>("update_category_preset", input);
      await refreshCategories();
      return updated;
    },
    [callZome, refreshCategories],
  );

  useEffect(() => {
    if (!isConnected) return;
    void refreshNeighborhoods();
  }, [isConnected, refreshNeighborhoods]);

  useEffect(() => {
    if (!isConnected) return;
    if (!selectedNeighborhoodRoot) {
      setCategories([]);
      return;
    }
    void refreshCategories();
  }, [isConnected, refreshCategories, selectedNeighborhoodRoot]);

  return {
    neighborhoods,
    categories,
    loading,
    error,
    refreshNeighborhoods,
    refreshCategories,
    createNeighborhood,
    joinNeighborhood,
    createCategoryPreset,
    updateCategoryPreset,
  };
}
