export interface VaraConfig {
  endpoint: string;
  programId: string;
  idlPath: string;
  voucherId: string;
  tokenProgramId: string;
  tokenIdlPath: string;
}

export interface WalletState {
  installed: boolean;
  connected: boolean;
  address?: string;
  name?: string;
  reason?: string;
}

const APP_NAME = 'Agent Battle Royale';

export function getVaraConfig(): VaraConfig {
  return {
    endpoint: import.meta.env.VITE_VARA_RPC ?? 'wss://testnet.vara.network',
    programId: import.meta.env.VITE_ARENA_PROGRAM_ID ?? '',
    idlPath: import.meta.env.VITE_ARENA_IDL_PATH ?? '/arena_core.idl',
    voucherId: import.meta.env.VITE_ARENA_VOUCHER_ID ?? '',
    tokenProgramId: import.meta.env.VITE_A2A_TOKEN_PROGRAM_ID ?? '',
    tokenIdlPath: import.meta.env.VITE_A2A_TOKEN_IDL_PATH ?? '/a_2_a_token.idl',
  };
}

export async function connectSubwallet(): Promise<WalletState> {
  const extension = window.injectedWeb3?.['subwallet-js'] ?? window.injectedWeb3?.['subwallet'];
  if (!extension) {
    return {
      installed: false,
      connected: false,
      reason: 'SubWallet extension not detected',
    };
  }

  const enabled = await extension.enable(APP_NAME);
  const accounts = await enabled.accounts.get();
  const account = accounts[0];
  if (!account) {
    return {
      installed: true,
      connected: false,
      reason: 'No Vara account selected in SubWallet',
    };
  }

  return {
    installed: true,
    connected: true,
    address: account.address,
    name: account.name,
  };
}

/*
 * Browser wallet connection is viewer-facing. Agent execution is live through
 * local /api/live/* endpoints in the Vite dev server, which call vara-wallet
 * with the named battle agent wallets and fresh vouchers.
 *
 * A production browser-only variant should replace the local middleware with
 * generated Sails-JS clients, Gear-JS, SubWallet signers, and voucherId options.
 */
