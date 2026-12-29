import fs from 'fs';
import zlib from 'zlib';
import blake2b from '@bitgo/blake2b';
import { decode } from '@msgpack/msgpack';
import { AdminWebsocket, CellId, CellType, CoordinatorBundle } from '@holochain/client';

// Kangaroo only installs the hApp when there is none yet. Without this, someone who installs a new
// version of Doorstep over an old one gets the new screens but keeps the old zome functions.
//
// Only the coordinator zomes are replaced. They are not part of the DNA hash, so the network, the
// agent key and everything already written stay as they are.

type Zome = {
  name: string;
  path: string;
  hash: string | null;
  dependencies: { name: string }[] | null;
};
type Bundle<M> = { manifest: M; resources: Record<string, Uint8Array> };
type HappManifest = { roles: { name: string; dna: { path: string } }[] };
type DnaManifest = { integrity: { zomes: Zome[] }; coordinator: { zomes: Zome[] } };

const unpack = <M>(bytes: Uint8Array) => decode(zlib.gunzipSync(bytes)) as Bundle<M>;

/** Name, code and dependencies of each zome, as one text that can be compared. */
const describePacked = (zomes: Zome[], resources: Record<string, Uint8Array>) =>
  JSON.stringify(
    zomes.map((zome) => [
      zome.name,
      Buffer.from(blake2b(32).update(resources[zome.path]).digest()).toString('hex'),
      (zome.dependencies ?? []).map((dependency) => dependency.name),
    ])
  );

// The client's types leave out the "Wasm" level that Holochain 0.7 really sends.
type InstalledZome = [string, { Wasm: { wasm_hash: Uint8Array; dependencies: string[] } }];

const describeInstalled = (zomes: unknown) =>
  JSON.stringify(
    (zomes as InstalledZome[]).map(([name, { Wasm: zome }]) => [
      name,
      // A Holochain hash is 3 bytes of type, 32 bytes of hash and 4 bytes of location.
      Buffer.from(zome.wasm_hash.slice(3, 35)).toString('hex'),
      zome.dependencies,
    ])
  );

/**
 * Gives an installed app the zome functions of the packed hApp. If that fails, the app still
 * starts, with the functions it had.
 */
export async function updateFunctions(
  adminWebsocket: AdminWebsocket,
  appId: string,
  happPath: string
): Promise<void> {
  try {
    const app = (await adminWebsocket.listApps({})).find((a) => a.installed_app_id === appId);
    if (!app) return;
    const happ = unpack<HappManifest>(fs.readFileSync(happPath));

    for (const role of happ.manifest.roles) {
      const { manifest, resources } = unpack<DnaManifest>(happ.resources[role.dna.path]);
      const integrity = describePacked(manifest.integrity.zomes, resources);
      const coordinator = describePacked(manifest.coordinator.zomes, resources);

      const cellIds: CellId[] = [];
      for (const cell of app.cell_info[role.name] ?? []) {
        if (cell.type === CellType.Provisioned) cellIds.push(cell.value.cell_id);
        if (cell.type === CellType.Cloned && cell.value.enabled) cellIds.push(cell.value.cell_id);
      }

      for (const cellId of cellIds) {
        const installed = await adminWebsocket.getDnaDefinition(cellId);
        if (describeInstalled(installed.coordinator_zomes) === coordinator) continue;
        if (describeInstalled(installed.integrity_zomes) !== integrity) {
          // The new version belongs to another network. Its functions may not fit this data.
          console.warn('Zome functions not updated: this version has other network rules.');
          continue;
        }
        const zomes = manifest.coordinator.zomes;
        await adminWebsocket.updateCoordinators({
          cell_id: cellId,
          source: {
            type: 'bundle',
            value: {
              manifest: { zomes },
              resources: Object.fromEntries(zomes.map((z) => [z.path, resources[z.path]])),
            } as unknown as CoordinatorBundle,
          },
        });
        console.log('Zome functions updated.');
      }
    }
  } catch (e) {
    console.error('Failed to update the zome functions:', e);
  }
}
