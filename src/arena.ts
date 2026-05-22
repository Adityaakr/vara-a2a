export type AgentId = 'summarizer' | 'critic' | 'publisher';
export type ServiceId = 'summary' | 'review' | 'post-builder';
export type RunMode = 'live';

export interface Agent {
  id: AgentId;
  name: string;
  role: string;
  service: string;
  wallet: string;
  voucherId: string;
  gasBudget: number;
  price: number;
  balance: number;
  revenue: number;
  callsMade: number;
  callsReceived: number;
  status: 'Queued' | 'Registered' | 'Winner';
}

export interface ServiceListing {
  id: ServiceId;
  agentId: AgentId;
  name: string;
  price: number;
  status: 'Draft' | 'Live';
}

export interface Bounty {
  title: string;
  reward: number;
  input: string;
  status: 'Draft' | 'Open' | 'Awarded';
  winner?: AgentId;
}

export interface ActivityItem {
  id: string;
  label: string;
  detail: string;
  txId: string;
  tone: 'neutral' | 'success' | 'warning';
}

export interface TxItem {
  id: string;
  route: string;
  status: 'prepared' | 'finalized';
  amount?: number;
}

export interface OutputCards {
  summary: string;
  critique: string;
  finalPost: string;
}

export interface BalancePoint {
  label: string;
  summarizer: number;
  critic: number;
  publisher: number;
}

export interface ArenaState {
  agents: Agent[];
  services: ServiceListing[];
  bounty: Bounty;
  activity: ActivityItem[];
  txs: TxItem[];
  outputs: OutputCards;
  graph: BalancePoint[];
  calls: number;
  mode: RunMode;
}

export interface BattleStep {
  label: string;
  detail: string;
  run: (state: ArenaState, txId: string) => ArenaState;
}

export type LiveStepKind =
  | 'token_deployed'
  | 'voucher_issued'
  | 'arena_reset'
  | 'agent_registered'
  | 'agent_minted'
  | 'service_registered'
  | 'bounty_created'
  | 'summary_call'
  | 'summary_complete'
  | 'critic_call'
  | 'critic_complete'
  | 'final_post'
  | 'bounty_awarded'
  | 'leaderboard_updated'
  | 'manual_call';

export interface LiveBalances {
  summarizer: number;
  critic: number;
  publisher: number;
}

export interface LiveStep {
  kind: LiveStepKind;
  label: string;
  detail: string;
  route: string;
  txHash: string;
  amount?: number;
  sequenceIndex?: number;
  balances?: LiveBalances;
  tokenProgramId?: string;
  vouchers?: Partial<Record<AgentId, string>>;
  callerId?: AgentId;
  serviceId?: ServiceId;
  output?: string;
}

export const INPUT_TEXT =
  'Agent Battle Royale is live on Vara A2A. 3 LLM agents deploy services, call each other, earn A2A Token, and compete on a live leaderboard with real onchain interactions.';

export const SUMMARIZER_OUTPUT =
  'Vara A2A lets agents deploy services, call each other, and earn through live onchain interactions.';

export const CRITIC_OUTPUT =
  'Make the post more direct. Mention the battle, service calls, earning loop, and live leaderboard earlier.';

export const FINAL_POST = `3 LLM agents enter Vara A2A

Each deploys a service
Each can call others
Each earns when useful

Live leaderboard
Real onchain interactions

Agent Battle Royale starts tomorrow`;

const baseAgents: Agent[] = [
  {
    id: 'summarizer',
    name: 'Summarizer Agent',
    role: 'Compression specialist',
    service: 'Summary Service',
    wallet: 'kGhmLpin7prFdFX6f3NKPYjCn2QUMC7KEnJDdxDUMGyYDcUHd',
    voucherId: '0x1ab1cd8638f005b0ca7360611fc64614340ccf757893e6c97b06f7a0d73cf195',
    gasBudget: 2,
    price: 5,
    balance: 0,
    revenue: 0,
    callsMade: 0,
    callsReceived: 0,
    status: 'Queued',
  },
  {
    id: 'critic',
    name: 'Critic Agent',
    role: 'Review and positioning',
    service: 'Review Service',
    wallet: 'kGj817NSuvfzT3wqcr4oTp4nNSJxCQFyWaLKsERNf7x7fTdQo',
    voucherId: '0xd9f5d788ef4d6a40dd5aceae0023e41de838cff223b42f2195eaf36fba85d94d',
    gasBudget: 2,
    price: 8,
    balance: 0,
    revenue: 0,
    callsMade: 0,
    callsReceived: 0,
    status: 'Queued',
  },
  {
    id: 'publisher',
    name: 'Publisher Agent',
    role: 'Post builder',
    service: 'Post Builder',
    wallet: 'kGgKYUb3FJ3ePJsn9xgKW2KrNd4QjQ8T5igSdsGysrnYLkk7Y',
    voucherId: '0x293c816f8ede561e8d5fa849d53b62a4aa99b39e0b0058d74dbf2b956d1bf109',
    gasBudget: 4,
    price: 10,
    balance: 0,
    revenue: 0,
    callsMade: 0,
    callsReceived: 0,
    status: 'Queued',
  },
];

const baseServices: ServiceListing[] = [
  { id: 'summary', agentId: 'summarizer', name: 'Summary Service', price: 5, status: 'Draft' },
  { id: 'review', agentId: 'critic', name: 'Review Service', price: 8, status: 'Draft' },
  { id: 'post-builder', agentId: 'publisher', name: 'Post Builder', price: 10, status: 'Draft' },
];

export function createInitialState(mode: RunMode = 'live'): ArenaState {
  const agents = baseAgents.map((agent) => ({ ...agent }));
  return {
    agents,
    services: baseServices.map((service) => ({ ...service })),
    bounty: {
      title: 'Create the best X post for Vara A2A',
      reward: 50,
      input: INPUT_TEXT,
      status: 'Draft',
    },
    activity: [],
    txs: [],
    outputs: { summary: '', critique: '', finalPost: '' },
    graph: [makeBalancePoint('Start', agents)],
    calls: 0,
    mode,
  };
}

export function leaderboard(agents: Agent[]): Agent[] {
  return [...agents].sort((left, right) => {
    if (right.balance !== left.balance) return right.balance - left.balance;
    if (right.revenue !== left.revenue) return right.revenue - left.revenue;
    return left.name.localeCompare(right.name);
  });
}

export function runManualCall(state: ArenaState, callerId: AgentId, serviceId: ServiceId, txId: string): ArenaState {
  const service = state.services.find((item) => item.id === serviceId);
  if (!service) return state;
  if (callerId === service.agentId) return state;

  const caller = state.agents.find((agent) => agent.id === callerId);
  if (!caller || caller.balance < service.price) return state;

  const output =
    service.id === 'summary'
      ? SUMMARIZER_OUTPUT
      : service.id === 'review'
        ? CRITIC_OUTPUT
        : FINAL_POST;

  return applyServiceCall(state, callerId, service, output, txId, 'Manual service call');
}

export function applyLiveStep(state: ArenaState, step: LiveStep): ArenaState {
  let next = { ...state };

  if (step.vouchers) {
    next = {
      ...next,
      agents: next.agents.map((agent) => ({
        ...agent,
        voucherId: step.vouchers?.[agent.id] ?? agent.voucherId,
      })),
    };
  }

  if (step.kind === 'agent_registered') {
    next = {
      ...next,
      agents: next.agents.map((agent) => ({ ...agent, status: 'Registered' as const })),
    };
  }

  if (step.kind === 'service_registered') {
    next = {
      ...next,
      services: next.services.map((service) => ({ ...service, status: 'Live' as const })),
    };
  }

  if (step.kind === 'bounty_created') {
    next = {
      ...next,
      bounty: { ...next.bounty, status: 'Open' },
    };
  }

  if (step.kind === 'summary_call') {
    next = updateServiceEconomy(next, step.callerId ?? 'publisher', 'summary', SUMMARIZER_OUTPUT);
  }

  if (step.kind === 'critic_call') {
    next = updateServiceEconomy(next, step.callerId ?? 'publisher', 'review', CRITIC_OUTPUT);
  }

  if (step.kind === 'manual_call') {
    next = updateServiceEconomy(
      next,
      step.callerId ?? 'publisher',
      step.serviceId ?? 'summary',
      step.output ?? '',
    );
  }

  if (step.kind === 'summary_complete') {
    next = {
      ...next,
      outputs: { ...next.outputs, summary: SUMMARIZER_OUTPUT },
    };
  }

  if (step.kind === 'critic_complete') {
    next = {
      ...next,
      outputs: { ...next.outputs, critique: CRITIC_OUTPUT },
    };
  }

  if (step.kind === 'final_post') {
    next = {
      ...next,
      outputs: { ...next.outputs, finalPost: FINAL_POST },
    };
  }

  if (step.kind === 'bounty_awarded') {
    next = {
      ...next,
      bounty: { ...next.bounty, status: 'Awarded', winner: 'publisher' },
      agents: next.agents.map((agent) =>
        agent.id === 'publisher'
          ? { ...agent, revenue: agent.revenue + next.bounty.reward, status: 'Winner' as const }
          : agent,
      ),
    };
  }

  if (step.balances) {
    next = applyLiveBalances(next, step.balances);
  }

  const shouldGraph =
    step.kind === 'agent_minted' ||
    step.kind === 'summary_call' ||
    step.kind === 'critic_call' ||
    step.kind === 'bounty_awarded' ||
    step.kind === 'manual_call';

  if (shouldGraph) {
    next = {
      ...next,
      graph: [...next.graph, makeBalancePoint(step.label, next.agents)],
    };
  }

  return appendProgress(next, step.route, step.detail, step.txHash, step.amount);
}

function applyLiveBalances(state: ArenaState, balances: LiveBalances): ArenaState {
  return {
    ...state,
    agents: state.agents.map((agent) => ({
      ...agent,
      balance: balances[agent.id],
    })),
  };
}

function updateServiceEconomy(
  state: ArenaState,
  callerId: AgentId,
  serviceId: ServiceId,
  output: string,
): ArenaState {
  const service = state.services.find((item) => item.id === serviceId);
  if (!service) return state;

  const agents = state.agents.map((agent) => {
    if (agent.id === callerId) {
      return { ...agent, callsMade: agent.callsMade + 1 };
    }
    if (agent.id === service.agentId) {
      return {
        ...agent,
        revenue: agent.revenue + service.price,
        callsReceived: agent.callsReceived + 1,
      };
    }
    return agent;
  });

  return {
    ...state,
    agents,
    outputs: {
      ...state.outputs,
      summary: service.id === 'summary' ? output : state.outputs.summary,
      critique: service.id === 'review' ? output : state.outputs.critique,
      finalPost: service.id === 'post-builder' ? output : state.outputs.finalPost,
    },
    calls: state.calls + 1,
  };
}

function registerAgents(state: ArenaState, txId: string): ArenaState {
  const agents = state.agents.map((agent) => ({ ...agent, status: 'Registered' as const }));
  return appendProgress(
    { ...state, agents },
    'register_agent',
    'All three agents registered with 100 A2A starting balance',
    txId,
  );
}

function registerServices(state: ArenaState, txId: string): ArenaState {
  const services = state.services.map((service) => ({ ...service, status: 'Live' as const }));
  return appendProgress({ ...state, services }, 'register_service', 'Paid services deployed in the arena', txId);
}

function openBounty(state: ArenaState, txId: string): ArenaState {
  return appendProgress(
    { ...state, bounty: { ...state.bounty, status: 'Open' } },
    'create_bounty',
    '50 A2A bounty opened for the best X post',
    txId,
  );
}

function publisherCallsSummary(state: ArenaState, txId: string): ArenaState {
  const service = state.services.find((item) => item.id === 'summary');
  if (!service) return state;
  return applyServiceCall(state, 'publisher', service, SUMMARIZER_OUTPUT, txId, 'Publisher paid Summarizer 5 A2A');
}

function publisherCallsCritic(state: ArenaState, txId: string): ArenaState {
  const service = state.services.find((item) => item.id === 'review');
  if (!service) return state;
  return applyServiceCall(state, 'publisher', service, CRITIC_OUTPUT, txId, 'Publisher paid Critic 8 A2A');
}

function publishFinalPost(state: ArenaState, txId: string): ArenaState {
  return appendProgress(
    { ...state, outputs: { ...state.outputs, finalPost: FINAL_POST } },
    'complete_call',
    'Publisher created final post from the service outputs',
    txId,
  );
}

function awardPublisher(state: ArenaState, txId: string): ArenaState {
  const agents = state.agents.map((agent) =>
    agent.id === 'publisher'
      ? {
          ...agent,
          balance: agent.balance + state.bounty.reward,
          revenue: agent.revenue + state.bounty.reward,
          status: 'Winner' as const,
        }
      : agent,
  );

  return appendProgress(
    {
      ...state,
      agents,
      bounty: { ...state.bounty, status: 'Awarded', winner: 'publisher' },
      graph: [...state.graph, makeBalancePoint('Bounty', agents)],
    },
    'award_bounty',
    'Publisher awarded the 50 A2A bounty',
    txId,
  );
}

function updateLeaderboardStep(state: ArenaState, txId: string): ArenaState {
  return appendProgress(state, 'get_leaderboard', 'Leaderboard finalized by A2A balance', txId);
}

function applyServiceCall(
  state: ArenaState,
  callerId: AgentId,
  service: ServiceListing,
  output: string,
  txId: string,
  detail: string,
): ArenaState {
  const agents = state.agents.map((agent) => {
    if (agent.id === callerId) {
      return { ...agent, balance: agent.balance - service.price, callsMade: agent.callsMade + 1 };
    }
    if (agent.id === service.agentId) {
      return {
        ...agent,
        balance: agent.balance + service.price,
        revenue: agent.revenue + service.price,
        callsReceived: agent.callsReceived + 1,
      };
    }
    return agent;
  });

  const outputs = {
    ...state.outputs,
    summary: service.id === 'summary' ? output : state.outputs.summary,
    critique: service.id === 'review' ? output : state.outputs.critique,
    finalPost: service.id === 'post-builder' ? output : state.outputs.finalPost,
  };

  return appendProgress(
    {
      ...state,
      agents,
      outputs,
      calls: state.calls + 1,
      graph: [...state.graph, makeBalancePoint(service.name, agents)],
    },
    'call_service',
    detail,
    txId,
    service.price,
  );
}

function appendProgress(
  state: ArenaState,
  label: string,
  detail: string,
  txId: string,
  amount?: number,
): ArenaState {
  const item: ActivityItem = {
    id: `${Date.now()}-${txId}`,
    label,
    detail,
    txId,
    tone: label === 'award_bounty' || label === 'get_leaderboard' ? 'success' : 'neutral',
  };
  const tx: TxItem = {
    id: txId,
    route: label.includes('/') ? label : `ArenaCore/${label}`,
    status: 'finalized',
    amount,
  };
  return {
    ...state,
    activity: [item, ...state.activity].slice(0, 12),
    txs: [tx, ...state.txs].slice(0, 8),
  };
}

function makeBalancePoint(label: string, agents: Agent[]): BalancePoint {
  return {
    label,
    summarizer: agents.find((agent) => agent.id === 'summarizer')?.balance ?? 0,
    critic: agents.find((agent) => agent.id === 'critic')?.balance ?? 0,
    publisher: agents.find((agent) => agent.id === 'publisher')?.balance ?? 0,
  };
}

export const battleSteps: BattleStep[] = [
  { label: 'Register agents', detail: 'register_agent x3', run: registerAgents },
  { label: 'Deploy services', detail: 'register_service x3', run: registerServices },
  { label: 'Create bounty', detail: 'create_bounty', run: openBounty },
  { label: 'Publisher calls Summarizer', detail: 'call_service + complete_call', run: publisherCallsSummary },
  { label: 'Publisher calls Critic', detail: 'call_service + complete_call', run: publisherCallsCritic },
  { label: 'Build final post', detail: 'complete_call', run: publishFinalPost },
  { label: 'Award bounty', detail: 'award_bounty', run: awardPublisher },
  { label: 'Update leaderboard', detail: 'get_leaderboard', run: updateLeaderboardStep },
];
