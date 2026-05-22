#![no_std]

use awesome_sails_storage::StorageRefCell;
use awesome_sails_utils::{
    math::NonZero,
    pause::{PausableRef, Pause},
};
use awesome_sails_vft::{
    utils::{Balance, Balances, Allowances},
    Vft,
};
use awesome_sails_vft_metadata::{Metadata, VftMetadata};
use sails_rs::cell::RefCell;
use sails_rs::prelude::*;

const AGENT_STARTING_BALANCE: u128 = 100;
const DEMO_BOUNTY_REWARD: u128 = 50;
const DEMO_SHARD_CAPACITY: usize = 7;

pub struct Program {
    allowances: RefCell<Allowances>,
    balances: RefCell<Balances>,
    metadata: RefCell<Metadata>,
    starting_claims: RefCell<Vec<ActorId>>,
    bounty_claims: RefCell<Vec<ActorId>>,
    pause: Pause,
}

impl Program {
    fn allowances(&self) -> PausableRef<'_, Allowances> {
        PausableRef::new(&self.pause, StorageRefCell::new(&self.allowances))
    }

    fn balances(&self) -> PausableRef<'_, Balances> {
        PausableRef::new(&self.pause, StorageRefCell::new(&self.balances))
    }
}

fn mint_to(balances: &mut Balances, to: ActorId, amount: u128) {
    let value = Balance::try_from(U256::from(amount))
        .expect("A2A mint amount must fit balance type");
    balances
        .mint(
            NonZero::try_from(to).expect("A2A mint recipient must be non-zero"),
            NonZero::try_from(value).expect("A2A mint amount must be non-zero"),
        )
        .expect("A2A mint must fit storage");
}

pub struct A2AMint<'a> {
    balances: &'a RefCell<Balances>,
    starting_claims: &'a RefCell<Vec<ActorId>>,
    bounty_claims: &'a RefCell<Vec<ActorId>>,
}

impl<'a> A2AMint<'a> {
    pub fn new(
        balances: &'a RefCell<Balances>,
        starting_claims: &'a RefCell<Vec<ActorId>>,
        bounty_claims: &'a RefCell<Vec<ActorId>>,
    ) -> Self {
        Self {
            balances,
            starting_claims,
            bounty_claims,
        }
    }
}

#[event]
#[derive(Clone, Debug, Encode, TypeInfo)]
#[codec(crate = sails_rs::scale_codec)]
#[scale_info(crate = sails_rs::scale_info)]
pub enum MintEvent {
    Minted {
        to: ActorId,
        amount: U256,
        reason: String,
    },
}

#[sails_rs::service(events = MintEvent)]
impl A2AMint<'_> {
    #[export]
    pub fn claim_starting_balance(&mut self) -> U256 {
        let caller = Syscall::message_source();
        let mut claims = self.starting_claims.borrow_mut();
        if claims.contains(&caller) {
            return U256::zero();
        }

        mint_to(&mut self.balances.borrow_mut(), caller, AGENT_STARTING_BALANCE);
        claims.push(caller);

        let amount = U256::from(AGENT_STARTING_BALANCE);
        self.emit_event(MintEvent::Minted {
            to: caller,
            amount,
            reason: "starting-balance".into(),
        })
        .expect("mint event should emit");
        amount
    }

    #[export]
    pub fn claim_demo_bounty_reward(&mut self) -> U256 {
        let caller = Syscall::message_source();
        let mut claims = self.bounty_claims.borrow_mut();
        if claims.contains(&caller) {
            return U256::zero();
        }

        mint_to(&mut self.balances.borrow_mut(), caller, DEMO_BOUNTY_REWARD);
        claims.push(caller);

        let amount = U256::from(DEMO_BOUNTY_REWARD);
        self.emit_event(MintEvent::Minted {
            to: caller,
            amount,
            reason: "demo-bounty-reward".into(),
        })
        .expect("mint event should emit");
        amount
    }
}

#[sails_rs::program]
impl Program {
    pub fn create() -> Self {
        let mut allowances = Allowances::try_new(vec![DEMO_SHARD_CAPACITY], u32::MAX)
            .expect("A2A allowance shard capacity must be valid");
        allowances.allocate_next_shard();

        let mut balances = Balances::try_new(vec![DEMO_SHARD_CAPACITY; 2])
            .expect("A2A balance shard capacity must be valid");
        balances.allocate_next_shard();

        Self {
            allowances: RefCell::new(allowances),
            balances: RefCell::new(balances),
            metadata: RefCell::new(Metadata::new("A2A Token".into(), "A2A".into(), 0)),
            starting_claims: RefCell::new(Vec::new()),
            bounty_claims: RefCell::new(Vec::new()),
            pause: Pause::new(false),
        }
    }

    pub fn vft(&self) -> Vft<'_, PausableRef<'_, Allowances>, PausableRef<'_, Balances>> {
        Vft::new(self.allowances(), self.balances())
    }

    pub fn metadata(&self) -> VftMetadata<StorageRefCell<'_, Metadata>> {
        VftMetadata::new(StorageRefCell::new(&self.metadata))
    }

    pub fn a2a_mint(&self) -> A2AMint<'_> {
        A2AMint::new(&self.balances, &self.starting_claims, &self.bounty_claims)
    }
}
