{
  description = "Covenant — Holochain 0.7 dev shell (hc + Rust wasm + Node)";

  inputs = {
    holonix.url = "github:holochain/holonix?ref=main-0.7";
    nixpkgs.follows = "holonix/nixpkgs";
    flake-parts.follows = "holonix/flake-parts";
  };

  outputs = inputs@{ flake-parts, ... }:
    flake-parts.lib.mkFlake { inherit inputs; } {
      systems = builtins.attrNames inputs.holonix.devShells;

      perSystem = { inputs', pkgs, ... }: {
        devShells.default = pkgs.mkShell {
          # Do not use inputsFrom on holonix.devShells.default: it pulls the full
          # holonix shell graph. We list packages explicitly instead.
          # Omit holonix `bootstrap-srv` (can fail to compile). Tryorama tests use
          # Holochain dev-test bootstrap (see scripts/apply-tryorama-bootstrap.cjs postinstall).
          packages = (with inputs'.holonix.packages; [
            holochain
            hc
            hcterm
            lair-keystore
            hc-scaffold
            hn-introspect
            rust
          ]) ++ (with pkgs; [
            nodejs_22
            binaryen
          ]);

          shellHook = ''
            export RUSTFLAGS='--cfg getrandom_backend="custom"'
            echo "[covenant] Holonix 0.7 shell — hn-introspect && npm install && npm run build:zomes"
          '';
        };
      };
    };
}
