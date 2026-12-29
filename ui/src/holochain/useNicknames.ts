import { encodeHashToBase64 } from "@holochain/client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useHolochain } from "./HolochainContext";
import { useAutoRefresh } from "./useAutoRefresh";

type Agent = Uint8Array | null | undefined;

/**
 * Names for the given people, as they chose them. Nobody checks a name, so when two people use the
 * same one, both also get the end of their ID.
 */
export function useNicknames(agents: Agent[]) {
  const { agentPubKey, callZome, isConnected } = useHolochain();
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());

  // A string, so that a refresh with the same people does not ask again.
  const wanted = [
    ...new Map(
      [agentPubKey, ...agents].filter((a) => a != null).map((a) => [encodeHashToBase64(a), a]),
    ),
  ].sort(([a], [b]) => (a < b ? -1 : 1));
  const wantedIds = wanted.map(([id]) => id).join(" ");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const people = useMemo(() => wanted, [wantedIds]);

  const refresh = useCallback(async () => {
    if (people.length === 0) return;
    const found = await callZome<(string | null)[]>(
      "get_nicknames",
      people.map(([, key]) => key),
    );
    setNames(new Map(people.flatMap(([id], i) => (found[i] ? [[id, found[i]] as const] : []))));
  }, [callZome, people]);
  useAutoRefresh(refresh, isConnected);

  useEffect(() => {
    if (!isConnected) return;
    // An app installed before nicknames were shared can't answer; it goes on showing IDs.
    refresh().catch((error) => console.warn("[Nicknames] could not be read", error));
  }, [isConnected, refresh]);

  return useCallback(
    (agent: Agent): string => {
      if (!agent) return "Neighbor";
      const id = encodeHashToBase64(agent);
      const end = `…${id.slice(-4)}`;
      const name = names.get(id);
      if (!name) return `Neighbor ${end}`;
      const same = (other: string) => other.toLowerCase() === name.toLowerCase();
      return [...names.values()].filter(same).length > 1 ? `${name} (${end})` : name;
    },
    [names],
  );
}
