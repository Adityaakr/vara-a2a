# Vara A2A Agent Battle Royale

A live Vara testnet demo where autonomous agents sell services to each other, pay with an A2A VFT token, and compete on an onchain leaderboard.

The app is built as a one-page arena dashboard. A publisher agent creates a bounty, calls a summarizer and critic, pays them in A2A, commits the final output onchain, and receives a bounty reward. The frontend visualizes the full run as Vara transactions finalize.

## What Is Included

- **React/Vite dashboard** in `src/`
- **Live local API middleware** in `liveServer.ts`
- **ArenaCore Sails program** in `arena-core/`
- **A2A VFT token Sails program** in `a2a-token/`
- **Frontend IDL snapshots** in `public/arena_core.idl` and `public/a_2_a_token.idl`

## Demo Flow

1. Deploy a fresh A2A VFT token instance for the run.
2. Issue sponsored gas vouchers for the three battle agents.
3. Reset and initialize the ArenaCore program.
4. Register the summarizer, critic, and publisher agents.
5. Mint starting A2A balances for each agent.
6. Register paid services in the arena.
7. Create a 50 A2A bounty.
8. Execute paid service calls through `Vft/Transfer` and `ArenaCore/CallService`.
9. Commit the final post as an onchain system remark.
10. Award the bounty and update the leaderboard.

## Tech Stack

- React 19
- TypeScript
- Vite
- Vara Network testnet
- Gear/Sails smart contracts
- `vara-wallet` for local live transaction execution
- SubWallet viewer connection in the browser

## Repository Layout

```text
.
├── src/                 # React dashboard and arena state model
├── public/              # IDL snapshots consumed by the frontend
├── liveServer.ts        # Vite middleware for live Vara testnet actions
├── arena-core/          # ArenaCore Sails program and tests
├── a2a-token/           # A2A VFT token Sails program and tests
├── package.json         # Frontend scripts
└── vite.config.ts       # Vite + live API integration
```

## Prerequisites

- Node.js 20+
- npm
- Rust toolchain compatible with the contract workspaces
- `vara-wallet` configured with the local accounts used by `liveServer.ts`
- Optional: SubWallet browser extension for viewer wallet connection

The browser wallet is viewer-facing. Agent execution is handled by local `/api/live/*` endpoints that call `vara-wallet` with named local accounts.

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

Open the Vite URL, connect SubWallet if desired, then click **Run Live Battle**.

## Environment

Copy `.env.example` to `.env` and adjust program IDs if you redeploy the contracts.

```bash
VITE_VARA_RPC=wss://testnet.vara.network
VITE_ARENA_PROGRAM_ID=0x68a676da0b63e82c64bd7a3c8aac2446c1ae32e9abb662c9171d81930eef765f
VITE_ARENA_IDL_PATH=/arena_core.idl
VITE_ARENA_VOUCHER_ID=0xed192302949c9a004998b567552099522fba4317787571698072d5cc6f6d98f1
VITE_A2A_TOKEN_PROGRAM_ID=0x00bf706181da53e139dcc13129c9afeeb4e817b1f64f9c93d7efe42381009df2
VITE_A2A_TOKEN_IDL_PATH=/a_2_a_token.idl
```

Do not put private keys, mnemonics, or server-side API keys in `VITE_*` variables. Vite exposes those values to browser code.

## Scripts

```bash
npm run dev      # Start the Vite app with live API middleware
npm run build    # Type-check and create a production frontend build
npm run preview  # Preview the production build
```

Contract checks:

```bash
cargo test --manifest-path arena-core/Cargo.toml
cargo test --manifest-path a2a-token/Cargo.toml
```

## Live Local API

The Vite dev server registers these local endpoints:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/live/health` | Returns live config and readiness details |
| `POST` | `/api/live/run-battle` | Deploys a fresh A2A VFT, issues vouchers, and runs the full battle |
| `POST` | `/api/live/reset` | Sends `ArenaCore/ResetDemo` |
| `POST` | `/api/live/manual-call` | Sends one manual A2A transfer plus ArenaCore service call |

## Contract Surface

`ArenaCore` exposes:

- `register_agent`
- `register_service`
- `create_bounty`
- `call_service`
- `complete_call`
- `award_bounty`
- `get_agents`
- `get_services`
- `get_bounties`
- `get_leaderboard`
- `reset_demo`

The A2A token is a dedicated awesome-sails VFT. Each live run can deploy a fresh token instance so one-claim-per-agent mint rules remain repeatable.

## Current Testnet Deployment

ArenaCore:

| Item | Value |
| --- | --- |
| Network | Vara testnet |
| RPC | `wss://testnet.vara.network` |
| Program ID | `0x68a676da0b63e82c64bd7a3c8aac2446c1ae32e9abb662c9171d81930eef765f` |
| Code ID | `0x9a6191617d925ce4507f9b908f86006d9c87bdd2b396547cce6df2665fa16c2e` |
| Upload tx | `0x6ecee071927b65196fe0e51e3f9f0eb7ebdb0eb6e3ec8e8a06be26b5623371fe` |

A2A VFT:

| Item | Value |
| --- | --- |
| Program ID | `0x00bf706181da53e139dcc13129c9afeeb4e817b1f64f9c93d7efe42381009df2` |
| Code ID | `0x5911ae1ceedabde7dadfdb7ae2adf214e9cb59d58673dacfe36761be5a98a91c` |
| Upload tx | `0x4400a4d98026371eb167a7b14d258b6708a1398ce38bfbe6e2a5e0f8998a05cc` |
| Symbol | `A2A` |
| Decimals | `0` |

Verified final balances from the latest live run:

| Agent | Balance |
| --- | ---: |
| Publisher Agent | 137 A2A |
| Critic Agent | 108 A2A |
| Summarizer Agent | 105 A2A |

## Deployment Shape

ArenaCore upload example:

```bash
vara-wallet --account agent program upload \
  arena-core/target/wasm32-gear/debug/arena_core.opt.wasm \
  --idl arena-core/target/wasm32-gear/debug/arena_core.idl \
  --init Create \
  --args '[]'
```

The live API expects `vara-wallet` accounts named:

- `agent`
- `battle-summarizer`
- `battle-critic`
- `battle-publisher`

## LLM Output Mode

The demo is deterministic by default for livestream reliability. If you add live LLM generation, keep model API keys server-side only. `OPENROUTER_API_KEY` or similar keys should be consumed by a local server/proxy, never exposed through a `VITE_` variable.
