import type { IncomingMessage, ServerResponse } from 'node:http';
import { execFile } from 'node:child_process';
import { Buffer } from 'node:buffer';
import type { ViteDevServer } from 'vite';
import type { AgentId, LiveBalances, LiveStep, ServiceId } from './src/arena';

type JsonRecord = Record<string, unknown>;

interface LiveEnv {
  VITE_ARENA_PROGRAM_ID?: string;
  VITE_ARENA_IDL_PATH?: string;
  VITE_A2A_TOKEN_PROGRAM_ID?: string;
  VITE_A2A_TOKEN_IDL_PATH?: string;
}

interface CommandResult extends JsonRecord {
  txHash?: string;
  programId?: string;
  codeId?: string;
  voucherId?: string;
  result?: unknown;
}

const AGENTS: Record<AgentId, { walletName: string; address: string; label: string; serviceId: ServiceId }> = {
  summarizer: {
    walletName: 'battle-summarizer',
    address: 'kGhmLpin7prFdFX6f3NKPYjCn2QUMC7KEnJDdxDUMGyYDcUHd',
    label: 'Summarizer Agent',
    serviceId: 'summary',
  },
  critic: {
    walletName: 'battle-critic',
    address: 'kGj817NSuvfzT3wqcr4oTp4nNSJxCQFyWaLKsERNf7x7fTdQo',
    label: 'Critic Agent',
    serviceId: 'review',
  },
  publisher: {
    walletName: 'battle-publisher',
    address: 'kGgKYUb3FJ3ePJsn9xgKW2KrNd4QjQ8T5igSdsGysrnYLkk7Y',
    label: 'Publisher Agent',
    serviceId: 'post-builder',
  },
};

const SERVICES: Record<ServiceId, { provider: AgentId; name: string; price: number; arenaId: number }> = {
  summary: { provider: 'summarizer', name: 'Summary Service', price: 5, arenaId: 1 },
  review: { provider: 'critic', name: 'Review Service', price: 8, arenaId: 2 },
  'post-builder': { provider: 'publisher', name: 'Post Builder', price: 10, arenaId: 3 },
};

const ARENA_AGENT_IDS: Record<AgentId, number> = {
  summarizer: 1,
  critic: 2,
  publisher: 3,
};

const INPUT_TEXT =
  'Agent Battle Royale is live on Vara A2A. 3 LLM agents deploy services, call each other, earn A2A Token, and compete on a live leaderboard with real onchain interactions.';

const SUMMARIZER_OUTPUT =
  'Vara A2A lets agents deploy services, call each other, and earn through live onchain interactions.';

const CRITIC_OUTPUT =
  'Make the post more direct. Mention the battle, service calls, earning loop, and live leaderboard earlier.';

const FINAL_POST = `3 LLM agents enter Vara A2A

Each deploys a service
Each can call others
Each earns when useful

Live leaderboard
Real onchain interactions

Agent Battle Royale starts tomorrow`;

const ROOT = process.cwd();
const TOKEN_WASM = 'a2a-token/target/wasm32-gear/release/a_2_a_token.opt.wasm';
const TOKEN_IDL = 'a2a-token/target/wasm32-gear/release/a_2_a_token.idl';
const ARENA_IDL = 'arena-core/target/wasm32-gear/debug/arena_core.idl';

export function configureLiveApi(server: ViteDevServer, env: LiveEnv): void {
  server.middlewares.use('/api/live/health', (_req, res) => {
    sendJson(res, {
      ok: true,
      mode: 'live',
      arenaProgramId: getArenaProgramId(env),
      configuredTokenProgramId: env.VITE_A2A_TOKEN_PROGRAM_ID ?? '',
    });
  });

  server.middlewares.use('/api/live/run-battle', async (req, res) => {
    if (req.method !== 'POST') return methodNotAllowed(res);
    try {
      sendJson(res, await runLiveBattle(env));
    } catch (error) {
      sendError(res, error);
    }
  });

  server.middlewares.use('/api/live/reset', async (req, res) => {
    if (req.method !== 'POST') return methodNotAllowed(res);
    try {
      const arenaProgramId = getArenaProgramId(env);
      const reset = await callProgram('agent', arenaProgramId, 'ArenaCore/ResetDemo', [], getArenaIdlPath(env));
      const step: LiveStep = {
        kind: 'arena_reset',
        label: 'Arena reset',
        detail: 'ArenaCore state reset on Vara testnet',
        route: 'ArenaCore/ResetDemo',
        txHash: requireTx(reset),
        sequenceIndex: 0,
      };
      sendJson(res, { ok: true, step });
    } catch (error) {
      sendError(res, error);
    }
  });

  server.middlewares.use('/api/live/manual-call', async (req, res) => {
    if (req.method !== 'POST') return methodNotAllowed(res);
    try {
      const body = await readJson(req);
      sendJson(res, await runManualLiveCall(env, body));
    } catch (error) {
      sendError(res, error);
    }
  });
}

async function runLiveBattle(env: LiveEnv): Promise<JsonRecord> {
  const arenaProgramId = getArenaProgramId(env);
  const steps: LiveStep[] = [];

  const deploy = await runVara([
    '--account',
    'agent',
    'program',
    'upload',
    TOKEN_WASM,
    '--idl',
    TOKEN_IDL,
    '--init',
    'Create',
    '--args',
    '[]',
  ]);
  const tokenProgramId = String(deploy.programId);
  steps.push({
    kind: 'token_deployed',
    label: 'A2A token deployed',
    detail: `Fresh A2A VFT live at ${shortId(tokenProgramId)}`,
    route: 'A2AToken/Deploy',
    txHash: requireTx(deploy),
    tokenProgramId,
  });

  const voucherPrograms = `${arenaProgramId},${tokenProgramId}`;
  const vouchers = {
    summarizer: await issueVoucher('summarizer', '3', voucherPrograms),
    critic: await issueVoucher('critic', '3', voucherPrograms),
    publisher: await issueVoucher('publisher', '8', voucherPrograms),
  } satisfies Record<AgentId, CommandResult>;

  const voucherIds: Record<AgentId, string> = {
    summarizer: requireVoucher(vouchers.summarizer),
    critic: requireVoucher(vouchers.critic),
    publisher: requireVoucher(vouchers.publisher),
  };

  steps.push({
    kind: 'voucher_issued',
    label: 'Agent vouchers issued',
    detail: 'Fresh gas vouchers restricted to ArenaCore and the new A2A VFT',
    route: 'Voucher/Issue',
    txHash: requireTx(vouchers.publisher),
    vouchers: voucherIds,
  });

  const reset = await callProgram('battle-publisher', arenaProgramId, 'ArenaCore/ResetDemo', [], getArenaIdlPath(env), voucherIds.publisher);
  steps.push({
    kind: 'arena_reset',
    label: 'Arena reset',
    detail: 'ArenaCore state reset before live run',
    route: 'ArenaCore/ResetDemo',
    txHash: requireTx(reset),
    sequenceIndex: 0,
  });

  await registerAgent('summarizer', voucherIds, arenaProgramId, steps);
  await registerAgent('critic', voucherIds, arenaProgramId, steps);
  await registerAgent('publisher', voucherIds, arenaProgramId, steps);

  await mintStartingBalance('summarizer', voucherIds, tokenProgramId, steps);
  await mintStartingBalance('critic', voucherIds, tokenProgramId, steps);
  await mintStartingBalance('publisher', voucherIds, tokenProgramId, steps);

  await registerService('summarizer', 'summary', voucherIds, arenaProgramId, steps);
  await registerService('critic', 'review', voucherIds, arenaProgramId, steps);
  await registerService('publisher', 'post-builder', voucherIds, arenaProgramId, steps);

  const bounty = await callProgram(
    'battle-publisher',
    arenaProgramId,
    'ArenaCore/CreateBounty',
    ['Create the best X post for Vara A2A', 50, INPUT_TEXT],
    getArenaIdlPath(env),
    voucherIds.publisher,
  );
  steps.push({
    kind: 'bounty_created',
    label: 'Bounty created',
    detail: '50 A2A bounty opened on ArenaCore',
    route: 'ArenaCore/CreateBounty',
    txHash: requireTx(bounty),
    amount: 50,
    sequenceIndex: 2,
  });

  await runServiceCall('summary', tokenProgramId, arenaProgramId, voucherIds, steps);
  await runServiceCall('review', tokenProgramId, arenaProgramId, voucherIds, steps);

  const finalRemark = await runVara([
    '--account',
    AGENTS.publisher.walletName,
    'tx',
    'system',
    'remark',
    JSON.stringify(`0x${Buffer.from(FINAL_POST, 'utf8').toString('hex')}`),
  ]);
  steps.push({
    kind: 'final_post',
    label: 'Final post committed',
    detail: 'Publisher Agent committed the generated post as an onchain system remark',
    route: 'System/remark',
    txHash: requireTx(finalRemark),
    sequenceIndex: 5,
  });

  const bountyReward = await callProgram(
    AGENTS.publisher.walletName,
    tokenProgramId,
    'A2AMint/ClaimDemoBountyReward',
    [],
    TOKEN_IDL,
    voucherIds.publisher,
  );
  const award = await callProgram(
    AGENTS.publisher.walletName,
    arenaProgramId,
    'ArenaCore/AwardBounty',
    [1, ARENA_AGENT_IDS.publisher],
    getArenaIdlPath(env),
    voucherIds.publisher,
  );
  steps.push({
    kind: 'bounty_awarded',
    label: 'Bounty awarded',
    detail: 'Publisher self-minted the 50 A2A bounty reward and ArenaCore awarded the bounty',
    route: 'A2AMint/ClaimDemoBountyReward',
    txHash: requireTx(bountyReward),
    amount: 50,
    balances: await readBalances(tokenProgramId),
    sequenceIndex: 6,
  });
  steps.push({
    kind: 'leaderboard_updated',
    label: 'Leaderboard updated',
    detail: 'ArenaCore leaderboard queried after final balances settled',
    route: 'ArenaCore/GetLeaderboard',
    txHash: requireTx(award),
    balances: await readBalances(tokenProgramId),
    sequenceIndex: 7,
  });

  return {
    ok: true,
    mode: 'live',
    arenaProgramId,
    tokenProgramId,
    tokenCodeId: deploy.codeId,
    tokenDeployTx: deploy.txHash,
    vouchers: voucherIds,
    steps,
    balances: await readBalances(tokenProgramId),
  };
}

async function registerAgent(
  agentId: AgentId,
  vouchers: Record<AgentId, string>,
  arenaProgramId: string,
  steps: LiveStep[],
): Promise<void> {
  const agent = AGENTS[agentId];
  const result = await callProgram(
    agent.walletName,
    arenaProgramId,
    'ArenaCore/RegisterAgent',
    [agent.label, 100],
    ARENA_IDL,
    vouchers[agentId],
  );
  steps.push({
    kind: 'agent_registered',
    label: `${agent.label} registered`,
    detail: `${agent.label} registered itself in ArenaCore`,
    route: 'ArenaCore/RegisterAgent',
    txHash: requireTx(result),
    sequenceIndex: 0,
  });
}

async function mintStartingBalance(
  agentId: AgentId,
  vouchers: Record<AgentId, string>,
  tokenProgramId: string,
  steps: LiveStep[],
): Promise<void> {
  const agent = AGENTS[agentId];
  const result = await callProgram(
    agent.walletName,
    tokenProgramId,
    'A2AMint/ClaimStartingBalance',
    [],
    TOKEN_IDL,
    vouchers[agentId],
  );
  steps.push({
    kind: 'agent_minted',
    label: `${agent.label} minted A2A`,
    detail: `${agent.label} self-minted 100 A2A from its own wallet`,
    route: 'A2AMint/ClaimStartingBalance',
    txHash: requireTx(result),
    amount: 100,
    balances: await readBalances(tokenProgramId),
    sequenceIndex: 0,
  });
}

async function registerService(
  agentId: AgentId,
  serviceId: ServiceId,
  vouchers: Record<AgentId, string>,
  arenaProgramId: string,
  steps: LiveStep[],
): Promise<void> {
  const agent = AGENTS[agentId];
  const service = SERVICES[serviceId];
  const result = await callProgram(
    agent.walletName,
    arenaProgramId,
    'ArenaCore/RegisterService',
    [ARENA_AGENT_IDS[agentId], service.name, service.price],
    ARENA_IDL,
    vouchers[agentId],
  );
  steps.push({
    kind: 'service_registered',
    label: `${service.name} live`,
    detail: `${agent.label} registered ${service.name} for ${service.price} A2A`,
    route: 'ArenaCore/RegisterService',
    txHash: requireTx(result),
    amount: service.price,
    sequenceIndex: 1,
  });
}

async function runServiceCall(
  serviceId: 'summary' | 'review',
  tokenProgramId: string,
  arenaProgramId: string,
  vouchers: Record<AgentId, string>,
  steps: LiveStep[],
): Promise<void> {
  const service = SERVICES[serviceId];
  const provider = AGENTS[service.provider];
  const transfer = await callProgram(
    AGENTS.publisher.walletName,
    tokenProgramId,
    'Vft/Transfer',
    [provider.address, service.price],
    TOKEN_IDL,
    vouchers.publisher,
  );
  const call = await callProgram(
    AGENTS.publisher.walletName,
    arenaProgramId,
    'ArenaCore/CallService',
    [ARENA_AGENT_IDS.publisher, service.arenaId],
    ARENA_IDL,
    vouchers.publisher,
  );
  const callId = getResultId(call) ?? (serviceId === 'summary' ? 1 : 2);
  const output = serviceId === 'summary' ? SUMMARIZER_OUTPUT : CRITIC_OUTPUT;
  const complete = await callProgram(
    provider.walletName,
    arenaProgramId,
    'ArenaCore/CompleteCall',
    [callId, output],
    ARENA_IDL,
    vouchers[service.provider],
  );

  steps.push({
    kind: serviceId === 'summary' ? 'summary_call' : 'critic_call',
    label: `Publisher paid ${provider.label}`,
    detail: `Publisher paid ${provider.label} ${service.price} A2A with Vft/Transfer`,
    route: 'Vft/Transfer',
    txHash: requireTx(transfer),
    amount: service.price,
    balances: await readBalances(tokenProgramId),
    callerId: 'publisher',
    serviceId,
    sequenceIndex: serviceId === 'summary' ? 3 : 4,
  });
  steps.push({
    kind: serviceId === 'summary' ? 'summary_complete' : 'critic_complete',
    label: `${provider.label} completed call`,
    detail: `${provider.label} returned deterministic service output on ArenaCore`,
    route: 'ArenaCore/CompleteCall',
    txHash: requireTx(complete),
    sequenceIndex: serviceId === 'summary' ? 3 : 4,
  });
}

async function runManualLiveCall(env: LiveEnv, body: JsonRecord): Promise<JsonRecord> {
  const tokenProgramId = String(body.tokenProgramId || env.VITE_A2A_TOKEN_PROGRAM_ID || '');
  const callerId = String(body.callerId) as AgentId;
  const serviceId = String(body.serviceId) as ServiceId;
  const voucherId = String(body.voucherId || '');
  const arenaProgramId = getArenaProgramId(env);

  if (!tokenProgramId) throw new Error('Missing tokenProgramId for live manual call');
  if (!AGENTS[callerId]) throw new Error(`Unknown caller: ${callerId}`);
  if (!SERVICES[serviceId]) throw new Error(`Unknown service: ${serviceId}`);

  const service = SERVICES[serviceId];
  const provider = AGENTS[service.provider];
  if (callerId === service.provider) {
    throw new Error('Manual live call must target another agent service');
  }

  const transfer = await callProgram(
    AGENTS[callerId].walletName,
    tokenProgramId,
    'Vft/Transfer',
    [provider.address, service.price],
    TOKEN_IDL,
    voucherId || undefined,
  );
  const call = await callProgram(
    AGENTS[callerId].walletName,
    arenaProgramId,
    'ArenaCore/CallService',
    [ARENA_AGENT_IDS[callerId], service.arenaId],
    ARENA_IDL,
    voucherId || undefined,
  );
  const output = serviceId === 'summary' ? SUMMARIZER_OUTPUT : serviceId === 'review' ? CRITIC_OUTPUT : FINAL_POST;
  await callProgram(
    provider.walletName,
    arenaProgramId,
    'ArenaCore/CompleteCall',
    [getResultId(call) ?? 1, output],
    ARENA_IDL,
  );

  const step: LiveStep = {
    kind: 'manual_call',
    label: 'Manual live call',
    detail: `${AGENTS[callerId].label} paid ${provider.label} ${service.price} A2A`,
    route: 'Vft/Transfer',
    txHash: requireTx(transfer),
    amount: service.price,
    balances: await readBalances(tokenProgramId),
    callerId,
    serviceId,
    output,
  };

  return { ok: true, step };
}

async function issueVoucher(agentId: AgentId, value: string, programs: string): Promise<CommandResult> {
  return runVara([
    '--account',
    'agent',
    'voucher',
    'issue',
    AGENTS[agentId].address,
    value,
    '--duration',
    '4000',
    '--programs',
    programs,
  ]);
}

async function callProgram(
  account: string,
  programId: string,
  method: string,
  args: unknown[],
  idl: string,
  voucherId?: string,
): Promise<CommandResult> {
  const command = ['--account', account, 'call', programId, method, '--args', JSON.stringify(args), '--idl', idl];
  if (voucherId) command.push('--voucher', voucherId);
  return runVara(command);
}

async function readBalances(tokenProgramId: string): Promise<LiveBalances> {
  const [summarizer, critic, publisher] = await Promise.all([
    readBalance(tokenProgramId, AGENTS.summarizer.address),
    readBalance(tokenProgramId, AGENTS.critic.address),
    readBalance(tokenProgramId, AGENTS.publisher.address),
  ]);
  return { summarizer, critic, publisher };
}

async function readBalance(tokenProgramId: string, address: string): Promise<number> {
  const result = await runVara([
    'call',
    tokenProgramId,
    'Vft/BalanceOf',
    '--args',
    JSON.stringify([address]),
    '--idl',
    TOKEN_IDL,
  ]);
  return Number(result.result ?? 0);
}

async function runVara(args: string[]): Promise<CommandResult> {
  const stdout = await new Promise<string>((resolve, reject) => {
    execFile('vara-wallet', args, { cwd: ROOT, maxBuffer: 1024 * 1024 * 20 }, (error, out, stderr) => {
      if (error) {
        reject(new Error(`${stderr || out || error.message}`.trim()));
        return;
      }
      resolve(out.trim());
    });
  });

  try {
    return JSON.parse(stdout) as CommandResult;
  } catch {
    throw new Error(`vara-wallet returned non-JSON output: ${stdout}`);
  }
}

function getArenaProgramId(env: LiveEnv): string {
  const programId = env.VITE_ARENA_PROGRAM_ID;
  if (!programId) throw new Error('Missing VITE_ARENA_PROGRAM_ID');
  return programId;
}

function getArenaIdlPath(env: LiveEnv): string {
  return env.VITE_ARENA_IDL_PATH?.startsWith('/') ? ARENA_IDL : env.VITE_ARENA_IDL_PATH || ARENA_IDL;
}

function requireTx(result: CommandResult): string {
  const txHash = result.txHash;
  if (!txHash) throw new Error(`Expected txHash in vara-wallet result: ${JSON.stringify(result)}`);
  return txHash;
}

function requireVoucher(result: CommandResult): string {
  const voucherId = result.voucherId;
  if (!voucherId) throw new Error(`Expected voucherId in vara-wallet result: ${JSON.stringify(result)}`);
  return voucherId;
}

function getResultId(result: CommandResult): number | undefined {
  const payload = result.result as { id?: unknown } | undefined;
  return typeof payload?.id === 'number' ? payload.id : undefined;
}

function shortId(value: string): string {
  return `${value.slice(0, 10)}...${value.slice(-6)}`;
}

async function readJson(req: IncomingMessage): Promise<JsonRecord> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as JsonRecord;
}

function sendJson(res: ServerResponse, payload: unknown): void {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function sendError(res: ServerResponse, error: unknown): void {
  res.statusCode = 500;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
}

function methodNotAllowed(res: ServerResponse): void {
  res.statusCode = 405;
  res.end('Method Not Allowed');
}
