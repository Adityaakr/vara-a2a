use a_2_a_token_client::{
    a_2_a_mint::A2AMint, metadata::Metadata, vft::Vft, A2ATokenClient, A2ATokenClientCtors,
};
use sails_rs::{client::*, gtest::*};

const ACTOR_ID: u64 = 42;
const RECIPIENT_ID: u64 = 7;

#[tokio::test]
async fn agents_can_self_mint_and_transfer_a2a() {
    let system = System::new();
    system.init_logger_with_default_filter("gwasm=debug,gtest=info,sails_rs=debug");
    system.mint_to(ACTOR_ID, 100_000_000_000_000);
    system.mint_to(RECIPIENT_ID, 100_000_000_000_000);
    let program_code_id = system.submit_code(a_2_a_token::WASM_BINARY);

    let env = GtestEnv::new(system, ACTOR_ID.into());

    let program = env
        .deploy::<a_2_a_token_client::A2ATokenClientProgram>(program_code_id, b"salt".to_vec())
        .create()
        .await
        .unwrap();

    let mut mint = program.a_2_a_mint();
    assert_eq!(
        mint.claim_starting_balance().await.unwrap(),
        100u128.into()
    );
    assert_eq!(mint.claim_starting_balance().await.unwrap(), 0u128.into());

    let mut vft = program.vft();
    assert_eq!(vft.balance_of(ACTOR_ID.into()).await.unwrap(), 100u128.into());
    assert_eq!(vft.total_supply().await.unwrap(), 100u128.into());

    assert!(vft
        .transfer(RECIPIENT_ID.into(), 5u128.into())
        .await
        .unwrap());
    assert_eq!(vft.balance_of(ACTOR_ID.into()).await.unwrap(), 95u128.into());
    assert_eq!(
        vft.balance_of(RECIPIENT_ID.into()).await.unwrap(),
        5u128.into()
    );

    assert_eq!(
        mint.claim_demo_bounty_reward().await.unwrap(),
        50u128.into()
    );
    assert_eq!(vft.balance_of(ACTOR_ID.into()).await.unwrap(), 145u128.into());
}

#[tokio::test]
async fn metadata_is_a2a() {
    let system = System::new();
    system.mint_to(ACTOR_ID, 100_000_000_000_000);
    let program_code_id = system.submit_code(a_2_a_token::WASM_BINARY);
    let env = GtestEnv::new(system, ACTOR_ID.into());
    let program = env
        .deploy::<a_2_a_token_client::A2ATokenClientProgram>(program_code_id, b"metadata".to_vec())
        .create()
        .await
        .unwrap();

    let metadata = program.metadata();
    assert_eq!(metadata.name().await.unwrap(), "A2A Token");
    assert_eq!(metadata.symbol().await.unwrap(), "A2A");
    assert_eq!(metadata.decimals().await.unwrap(), 0);
}
