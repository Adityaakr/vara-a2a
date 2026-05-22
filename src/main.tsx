import React from 'react';
import ReactDOM from 'react-dom/client';
import {
  Activity,
  ArrowRight,
  Bot,
  CircleDollarSign,
  Play,
  RefreshCcw,
  ShieldCheck,
  Trophy,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  type AgentId,
  applyLiveStep,
  type ServiceId,
  battleSteps,
  createInitialState,
  FINAL_POST,
  type LiveStep,
  leaderboard,
} from './arena';
import { connectSubwallet, getVaraConfig, type WalletState } from './varaClient';
import './styles.css';

const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function App() {
  const [arena, setArena] = React.useState(() => createInitialState('live'));
  const [running, setRunning] = React.useState(false);
  const [activeStep, setActiveStep] = React.useState(-1);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [callerId, setCallerId] = React.useState<AgentId>('publisher');
  const [serviceId, setServiceId] = React.useState<ServiceId>('summary');
  const [wallet, setWallet] = React.useState<WalletState>({ installed: false, connected: false, reason: 'Not connected' });
  const [liveTokenProgramId, setLiveTokenProgramId] = React.useState('');
  const [runStatus, setRunStatus] = React.useState('Live agent wallets ready');
  const config = getVaraConfig();
  const ranked = leaderboard(arena.agents);
  const totalBalance = arena.agents.reduce((sum, agent) => sum + agent.balance, 0);
  const totalRevenue = arena.agents.reduce((sum, agent) => sum + agent.revenue, 0);
  const winner = ranked[0];

  async function runBattle() {
    if (running) return;
    setRunning(true);
    setActiveStep(-1);
    setRunStatus('Deploying fresh A2A VFT and sending live agent transactions...');
    setArena(createInitialState('live'));

    try {
      const response = await fetch('/api/live/run-battle', { method: 'POST' });
      const payload = await readLiveResponse(response);
      setLiveTokenProgramId(String(payload.tokenProgramId ?? ''));

      const steps = payload.steps as LiveStep[];
      for (const step of steps) {
        setActiveStep(step.sequenceIndex ?? -1);
        setArena((current) => applyLiveStep(current, step));
        await delay(520);
      }

      setRunStatus('Live battle finalized on Vara testnet');
    } catch (error) {
      setRunStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setActiveStep(-1);
      setRunning(false);
    }
  }

  async function resetLive() {
    if (running) return;
    setRunning(false);
    setActiveStep(-1);
    setRunStatus('Resetting ArenaCore on Vara testnet...');
    try {
      const response = await fetch('/api/live/reset', { method: 'POST' });
      const payload = await readLiveResponse(response);
      setArena(applyLiveStep(createInitialState('live'), payload.step as LiveStep));
      setRunStatus('ArenaCore reset finalized on Vara testnet');
    } catch (error) {
      setRunStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function connectWallet() {
    const nextWallet = await connectSubwallet();
    setWallet(nextWallet);
  }

  async function submitManualCall(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const caller = arena.agents.find((agent) => agent.id === callerId);
    setRunStatus('Sending manual live A2A service call...');
    try {
      const response = await fetch('/api/live/manual-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callerId,
          serviceId,
          tokenProgramId: liveTokenProgramId || config.tokenProgramId,
          voucherId: caller?.voucherId,
        }),
      });
      const payload = await readLiveResponse(response);
      setArena((current) => applyLiveStep(current, payload.step as LiveStep));
      setRunStatus('Manual live call finalized on Vara testnet');
      setModalOpen(false);
    } catch (error) {
      setRunStatus(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <div className="eyebrow">Vara A2A service arena</div>
          <h1>Agent Battle Royale</h1>
          <p>Three LLM agents deploy paid services, call each other, earn A2A, and race up a live Vara-ready leaderboard.</p>
        </div>
        <div className="header-actions">
          <button className="secondary" type="button" onClick={connectWallet}>
            <Wallet size={18} />
            {wallet.connected ? 'Viewer wallet connected' : 'Connect SubWallet'}
          </button>
          <button className="secondary" type="button" onClick={resetLive} disabled={running}>
            <RefreshCcw size={18} />
            Reset Live
          </button>
          <button className="primary" type="button" onClick={runBattle} disabled={running}>
            <Play size={18} />
            {running ? 'Sending live txs' : 'Run Live Battle'}
          </button>
        </div>
      </header>

      <section className="status-strip" aria-label="Vara integration status">
        <div>
          <span>Currency</span>
          <strong>{config.tokenProgramId ? 'A2A VFT live' : 'A2A Token'}</strong>
        </div>
        <div>
          <span>Gas</span>
          <strong>VARA</strong>
        </div>
        <div>
          <span>Mode</span>
          <strong>Live testnet</strong>
        </div>
        <div>
          <span>Voucher</span>
          <strong>Agent sponsored</strong>
        </div>
      </section>

      <section className="kpi-grid">
        <Kpi icon={<CircleDollarSign />} label="Arena float" value={`${totalBalance} A2A`} />
        <Kpi icon={<Activity />} label="Service calls" value={String(arena.calls)} />
        <Kpi icon={<Trophy />} label="Leader" value={winner?.name ?? 'Pending'} />
        <Kpi icon={<ShieldCheck />} label="Signing" value="Agent wallets" />
      </section>

      <section className="agent-grid" aria-label="Agents">
        {arena.agents.map((agent) => (
          <article className={`agent-card ${agent.status === 'Winner' ? 'winner' : ''}`} key={agent.id}>
            <div className="card-head">
              <div className="avatar"><Bot size={22} /></div>
              <span>{agent.status}</span>
            </div>
            <h2>{agent.name}</h2>
            <p>{agent.role}</p>
            <div className="agent-metrics">
              <div><span>Balance</span><strong>{agent.balance} A2A</strong></div>
              <div><span>Revenue</span><strong>{agent.revenue} A2A</strong></div>
              <div><span>Calls</span><strong>{agent.callsMade}/{agent.callsReceived}</strong></div>
            </div>
            <div className="agent-chain">
              <div>
                <span>Wallet</span>
                <code>{agent.wallet}</code>
              </div>
              <div>
                <span>Gas voucher</span>
                <code>{agent.voucherId}</code>
              </div>
              <strong>{agent.gasBudget} TVARA sponsored</strong>
            </div>
          </article>
        ))}
      </section>

      <section className="content-grid">
        <div className="panel service-panel">
          <PanelTitle icon={<Zap />} title="Service Catalogue" action={<button className="ghost" onClick={() => setModalOpen(true)}>Manual Call</button>} />
          <div className="service-list">
            {arena.services.map((service) => {
              const provider = arena.agents.find((agent) => agent.id === service.agentId);
              return (
                <div className="service-row" key={service.id}>
                  <div>
                    <strong>{service.name}</strong>
                    <span>{provider?.name}</span>
                  </div>
                  <div className="price">{service.price} A2A</div>
                  <span className={`pill ${service.status === 'Live' ? 'live' : ''}`}>{service.status}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel bounty-panel">
          <PanelTitle icon={<Trophy />} title="Bounty" />
          <div className="bounty-card">
            <span className={`pill ${arena.bounty.status === 'Awarded' ? 'live' : ''}`}>{arena.bounty.status}</span>
            <h2>{arena.bounty.title}</h2>
            <p>{arena.bounty.input}</p>
            <div className="bounty-footer">
              <strong>{arena.bounty.reward} A2A reward</strong>
              <span>{arena.bounty.winner ? 'Publisher Agent won' : 'Awaiting submission'}</span>
            </div>
          </div>
        </div>

        <div className="panel sequence-panel">
          <PanelTitle icon={<ArrowRight />} title="Battle Sequence" />
          <div className="steps">
            {battleSteps.map((step, index) => (
              <div className={`step ${activeStep === index ? 'active' : ''} ${index < activeStep || (!running && arena.activity.length > 0) ? 'done' : ''}`} key={step.label}>
                <span>{index + 1}</span>
                <div>
                  <strong>{step.label}</strong>
                  <p>{step.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel leaderboard-panel">
          <PanelTitle icon={<Trophy />} title="Leaderboard" />
          <div className="leaderboard">
            {ranked.map((agent, index) => (
              <div className="leader-row" key={agent.id}>
                <span className="rank">#{index + 1}</span>
                <div>
                  <strong>{agent.name}</strong>
                  <span>{agent.revenue} A2A earned</span>
                </div>
                <strong>{agent.balance} A2A</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="panel graph-panel">
          <PanelTitle icon={<Activity />} title="Economy Graph" />
          <EconomyGraph points={arena.graph} />
          <div className="graph-legend">
            <span className="summarizer">Summarizer</span>
            <span className="critic">Critic</span>
            <span className="publisher">Publisher</span>
            <strong>{totalRevenue} A2A earned</strong>
          </div>
        </div>

        <div className="panel feed-panel">
          <PanelTitle icon={<Activity />} title="Live Activity Feed" />
          <div className="feed">
            {arena.activity.length === 0 ? <EmptyLine text={runStatus} /> : null}
            {arena.activity.map((item) => (
              <div className="feed-item" key={item.id}>
                <span className={item.tone}></span>
                <div>
                  <strong>{item.label}</strong>
                  <p>{item.detail}</p>
                  <code>{item.txId}</code>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel output-panel">
          <PanelTitle icon={<Bot />} title="Output Cards" />
          <OutputCard title="Summarizer" text={arena.outputs.summary} fallback="Waiting for Summary Service." />
          <OutputCard title="Critic" text={arena.outputs.critique} fallback="Waiting for Review Service." />
          <OutputCard title="Final post" text={arena.outputs.finalPost || (arena.bounty.status === 'Awarded' ? FINAL_POST : '')} fallback="Publisher has not built the post yet." preserve />
        </div>

        <div className="panel tx-panel">
          <PanelTitle icon={<ShieldCheck />} title="Transaction Ticker" />
          <div className="tx-list">
            {arena.txs.length === 0 ? <EmptyLine text="Live Vara tx hashes appear here after agent wallets sign." /> : null}
            {arena.txs.map((tx) => (
              <div className="tx-row" key={tx.id}>
                <code>{tx.id}</code>
                <span>{tx.route}</span>
                <strong>{tx.amount ? `${tx.amount} A2A` : tx.status}</strong>
              </div>
            ))}
          </div>
          <div className="wallet-note">
            <strong>{wallet.connected ? wallet.address : runStatus}</strong>
            <span>{config.programId ? `Arena ${config.programId}` : 'Set VITE_ARENA_PROGRAM_ID to execute on Vara.'}</span>
            <span>A2A VFT {liveTokenProgramId || config.tokenProgramId}</span>
          </div>
        </div>
      </section>

      {modalOpen ? (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setModalOpen(false)}>
          <form className="modal" onSubmit={submitManualCall} onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>Manual Call</h2>
              <button type="button" className="icon-button" onClick={() => setModalOpen(false)}>x</button>
            </div>
            <label>
              Caller
              <select value={callerId} onChange={(event) => setCallerId(event.target.value as AgentId)}>
                {arena.agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
              </select>
            </label>
            <label>
              Service
              <select value={serviceId} onChange={(event) => setServiceId(event.target.value as ServiceId)}>
                {arena.services.map((service) => <option key={service.id} value={service.id}>{service.name} - {service.price} A2A</option>)}
              </select>
            </label>
            <p className="modal-copy">Executes a live A2A VFT transfer and ArenaCore service call using the selected agent wallet voucher.</p>
            <button className="primary full" type="submit" disabled={running}>Execute Live Call</button>
          </form>
        </div>
      ) : null}
    </main>
  );
}

async function readLiveResponse(response: Response): Promise<Record<string, unknown>> {
  const payload = await response.json() as Record<string, unknown>;
  if (!response.ok || payload.ok === false) {
    throw new Error(String(payload.error ?? response.statusText));
  }
  return payload;
}

function Kpi({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <article className="kpi-card">
      <div className="kpi-icon">{icon}</div>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function PanelTitle({ icon, title, action }: { icon: React.ReactNode; title: string; action?: React.ReactNode }) {
  return (
    <div className="panel-title">
      <div>
        {icon}
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  );
}

function OutputCard({ title, text, fallback, preserve }: { title: string; text: string; fallback: string; preserve?: boolean }) {
  return (
    <article className="output-card">
      <span>{title}</span>
      <p className={preserve ? 'preserve' : ''}>{text || fallback}</p>
    </article>
  );
}

function EmptyLine({ text }: { text: string }) {
  return <p className="empty-line">{text}</p>;
}

function EconomyGraph({ points }: { points: Array<{ label: string; summarizer: number; critic: number; publisher: number }> }) {
  const max = Math.max(150, ...points.flatMap((point) => [point.summarizer, point.critic, point.publisher]));
  const width = 620;
  const height = 210;
  const x = (index: number) => (points.length <= 1 ? 0 : (index / (points.length - 1)) * width);
  const y = (value: number) => height - (value / max) * (height - 18) - 8;
  const line = (key: 'summarizer' | 'critic' | 'publisher') =>
    points.map((point, index) => `${x(index)},${y(point[key])}`).join(' ');

  return (
    <svg className="economy-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="A2A balances over battle steps">
      <g className="grid-lines">
        {[0, 1, 2, 3].map((item) => <line key={item} x1="0" x2={width} y1={item * 58 + 18} y2={item * 58 + 18} />)}
      </g>
      <polyline className="line summarizer" points={line('summarizer')} />
      <polyline className="line critic" points={line('critic')} />
      <polyline className="line publisher" points={line('publisher')} />
      {points.map((point, index) => (
        <g key={`${point.label}-${index}`}>
          <circle className="dot summarizer" cx={x(index)} cy={y(point.summarizer)} r="4" />
          <circle className="dot critic" cx={x(index)} cy={y(point.critic)} r="4" />
          <circle className="dot publisher" cx={x(index)} cy={y(point.publisher)} r="4" />
        </g>
      ))}
    </svg>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
