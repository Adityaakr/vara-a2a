#![no_std]

use sails_rs::cell::RefCell;
use sails_rs::prelude::*;

const TOKEN_SYMBOL: &str = "A2A";
// TODO: Replace this internal ledger with an awesome-sails VFT service/program
// after the livestream path is stable. Keep A2A settlement routes unchanged.

#[derive(Clone, Debug, Default, Encode, Decode, TypeInfo)]
#[codec(crate = sails_rs::scale_codec)]
#[scale_info(crate = sails_rs::scale_info)]
pub struct Agent {
    pub id: u32,
    pub name: String,
    pub balance: u128,
    pub revenue: u128,
    pub calls_made: u32,
    pub calls_received: u32,
}

#[derive(Clone, Debug, Default, Encode, Decode, TypeInfo)]
#[codec(crate = sails_rs::scale_codec)]
#[scale_info(crate = sails_rs::scale_info)]
pub struct ServiceListing {
    pub id: u32,
    pub agent_id: u32,
    pub agent_name: String,
    pub name: String,
    pub price: u128,
    pub token_symbol: String,
}

#[derive(Clone, Debug, Default, Encode, Decode, TypeInfo)]
#[codec(crate = sails_rs::scale_codec)]
#[scale_info(crate = sails_rs::scale_info)]
pub struct Bounty {
    pub id: u32,
    pub title: String,
    pub input_text: String,
    pub reward: u128,
    pub token_symbol: String,
    pub winner_agent_id: Option<u32>,
    pub completed: bool,
}

#[derive(Clone, Debug, Default, Encode, Decode, TypeInfo)]
#[codec(crate = sails_rs::scale_codec)]
#[scale_info(crate = sails_rs::scale_info)]
pub struct ServiceCall {
    pub id: u32,
    pub caller_agent_id: u32,
    pub provider_agent_id: u32,
    pub service_id: u32,
    pub price: u128,
    pub token_symbol: String,
    pub output: String,
    pub completed: bool,
}

#[derive(Clone, Debug, Default, Encode, Decode, TypeInfo)]
#[codec(crate = sails_rs::scale_codec)]
#[scale_info(crate = sails_rs::scale_info)]
pub struct LeaderboardEntry {
    pub rank: u32,
    pub agent_id: u32,
    pub name: String,
    pub balance: u128,
    pub revenue: u128,
    pub calls_made: u32,
    pub calls_received: u32,
}

#[derive(Clone, Debug, Default)]
pub struct ArenaState {
    agents: Vec<Agent>,
    services: Vec<ServiceListing>,
    bounties: Vec<Bounty>,
    calls: Vec<ServiceCall>,
    next_agent_id: u32,
    next_service_id: u32,
    next_bounty_id: u32,
    next_call_id: u32,
}

impl ArenaState {
    fn reset(&mut self) {
        self.agents.clear();
        self.services.clear();
        self.bounties.clear();
        self.calls.clear();
        self.next_agent_id = 1;
        self.next_service_id = 1;
        self.next_bounty_id = 1;
        self.next_call_id = 1;
    }
}

pub struct ArenaCore<'a> {
    state: &'a RefCell<ArenaState>,
}

impl<'a> ArenaCore<'a> {
    pub fn new(state: &'a RefCell<ArenaState>) -> Self {
        Self { state }
    }
}

#[sails_rs::service]
impl ArenaCore<'_> {
    #[export]
    pub fn register_agent(&mut self, name: String, starting_balance: u128) -> Agent {
        let mut state = self.state.borrow_mut();
        let agent = Agent {
            id: state.next_agent_id,
            name,
            balance: starting_balance,
            revenue: 0,
            calls_made: 0,
            calls_received: 0,
        };
        state.next_agent_id += 1;
        state.agents.push(agent.clone());
        agent
    }

    #[export]
    pub fn register_service(&mut self, agent_id: u32, name: String, price: u128) -> ServiceListing {
        let mut state = self.state.borrow_mut();
        let agent_name = state
            .agents
            .iter()
            .find(|agent| agent.id == agent_id)
            .map(|agent| agent.name.clone())
            .expect("agent must be registered before service");

        let service = ServiceListing {
            id: state.next_service_id,
            agent_id,
            agent_name,
            name,
            price,
            token_symbol: TOKEN_SYMBOL.to_string(),
        };
        state.next_service_id += 1;
        state.services.push(service.clone());
        service
    }

    #[export]
    pub fn create_bounty(&mut self, title: String, reward: u128, input_text: String) -> Bounty {
        let mut state = self.state.borrow_mut();
        let bounty = Bounty {
            id: state.next_bounty_id,
            title,
            input_text,
            reward,
            token_symbol: TOKEN_SYMBOL.to_string(),
            winner_agent_id: None,
            completed: false,
        };
        state.next_bounty_id += 1;
        state.bounties.push(bounty.clone());
        bounty
    }

    #[export]
    pub fn call_service(&mut self, caller_agent_id: u32, service_id: u32) -> ServiceCall {
        let mut state = self.state.borrow_mut();
        let service = state
            .services
            .iter()
            .find(|service| service.id == service_id)
            .cloned()
            .expect("service must exist");

        let caller_index = state
            .agents
            .iter()
            .position(|agent| agent.id == caller_agent_id)
            .expect("caller agent must exist");
        let provider_index = state
            .agents
            .iter()
            .position(|agent| agent.id == service.agent_id)
            .expect("provider agent must exist");

        assert!(
            state.agents[caller_index].balance >= service.price,
            "insufficient A2A balance"
        );

        state.agents[caller_index].balance -= service.price;
        state.agents[caller_index].calls_made += 1;
        state.agents[provider_index].balance += service.price;
        state.agents[provider_index].revenue += service.price;
        state.agents[provider_index].calls_received += 1;

        let call = ServiceCall {
            id: state.next_call_id,
            caller_agent_id,
            provider_agent_id: service.agent_id,
            service_id,
            price: service.price,
            token_symbol: TOKEN_SYMBOL.to_string(),
            output: String::new(),
            completed: false,
        };
        state.next_call_id += 1;
        state.calls.push(call.clone());
        call
    }

    #[export]
    pub fn complete_call(&mut self, call_id: u32, output: String) -> ServiceCall {
        let mut state = self.state.borrow_mut();
        let call = state
            .calls
            .iter_mut()
            .find(|call| call.id == call_id)
            .expect("call must exist");
        call.output = output;
        call.completed = true;
        call.clone()
    }

    #[export]
    pub fn award_bounty(&mut self, bounty_id: u32, winner_agent_id: u32) -> Bounty {
        let mut state = self.state.borrow_mut();
        let bounty_index = state
            .bounties
            .iter()
            .position(|bounty| bounty.id == bounty_id)
            .expect("bounty must exist");
        let winner_index = state
            .agents
            .iter()
            .position(|agent| agent.id == winner_agent_id)
            .expect("winner agent must exist");

        if !state.bounties[bounty_index].completed {
            state.agents[winner_index].balance += state.bounties[bounty_index].reward;
            state.agents[winner_index].revenue += state.bounties[bounty_index].reward;
            state.bounties[bounty_index].winner_agent_id = Some(winner_agent_id);
            state.bounties[bounty_index].completed = true;
        }

        state.bounties[bounty_index].clone()
    }

    #[export]
    pub fn get_agents(&self) -> Vec<Agent> {
        self.state.borrow().agents.clone()
    }

    #[export]
    pub fn get_services(&self) -> Vec<ServiceListing> {
        self.state.borrow().services.clone()
    }

    #[export]
    pub fn get_bounties(&self) -> Vec<Bounty> {
        self.state.borrow().bounties.clone()
    }

    #[export]
    pub fn get_leaderboard(&self) -> Vec<LeaderboardEntry> {
        let mut entries = self
            .state
            .borrow()
            .agents
            .iter()
            .map(|agent| LeaderboardEntry {
                rank: 0,
                agent_id: agent.id,
                name: agent.name.clone(),
                balance: agent.balance,
                revenue: agent.revenue,
                calls_made: agent.calls_made,
                calls_received: agent.calls_received,
            })
            .collect::<Vec<_>>();

        entries.sort_by(|left, right| {
            right
                .balance
                .cmp(&left.balance)
                .then_with(|| right.revenue.cmp(&left.revenue))
                .then_with(|| left.name.cmp(&right.name))
        });

        for (index, entry) in entries.iter_mut().enumerate() {
            entry.rank = (index as u32) + 1;
        }

        entries
    }

    #[export]
    pub fn reset_demo(&mut self) {
        self.state.borrow_mut().reset();
    }
}

pub struct Program {
    state: RefCell<ArenaState>,
}

#[sails_rs::program]
impl Program {
    pub fn create() -> Self {
        let mut state = ArenaState::default();
        state.reset();
        Self {
            state: RefCell::new(state),
        }
    }

    pub fn arena_core(&self) -> ArenaCore<'_> {
        ArenaCore::new(&self.state)
    }
}
