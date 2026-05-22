use arena_core_client::{ArenaCoreClient, ArenaCoreClientCtors, arena_core::*};
use sails_rs::{client::*, gtest::*};

const ACTOR_ID: u64 = 42;
const SUMMARIZER_OUTPUT: &str =
    "Vara A2A lets agents deploy services, call each other, and earn through live onchain interactions.";
const CRITIC_OUTPUT: &str =
    "Make the post more direct. Mention the battle, service calls, earning loop, and live leaderboard earlier.";
const INPUT_TEXT: &str =
    "Agent Battle Royale is live on Vara A2A. 3 LLM agents deploy services, call each other, earn A2A Token, and compete on a live leaderboard with real onchain interactions.";

#[tokio::test]
async fn battle_sequence_reaches_expected_balances() {
    let system = System::new();
    system.init_logger_with_default_filter("gwasm=debug,gtest=info,sails_rs=debug");
    system.mint_to(ACTOR_ID, 100_000_000_000_000);
    let program_code_id = system.submit_code(arena_core::WASM_BINARY);

    let env = GtestEnv::new(system, ACTOR_ID.into());

    let program = env
        .deploy::<arena_core_client::ArenaCoreClientProgram>(program_code_id, b"salt".to_vec())
        .create() // Call program's constructor
        .await
        .unwrap();

    let mut service_client = program.arena_core();
    service_client.reset_demo().await.unwrap();

    let summarizer = service_client
        .register_agent("Summarizer Agent".to_string(), 100)
        .await
        .unwrap();
    let critic = service_client
        .register_agent("Critic Agent".to_string(), 100)
        .await
        .unwrap();
    let publisher = service_client
        .register_agent("Publisher Agent".to_string(), 100)
        .await
        .unwrap();

    let summary_service = service_client
        .register_service(summarizer.id, "Summary Service".to_string(), 5)
        .await
        .unwrap();
    let critic_service = service_client
        .register_service(critic.id, "Review Service".to_string(), 8)
        .await
        .unwrap();
    service_client
        .register_service(publisher.id, "Post Builder".to_string(), 10)
        .await
        .unwrap();

    let bounty = service_client
        .create_bounty(
            "Create the best X post for Vara A2A".to_string(),
            50,
            INPUT_TEXT.to_string(),
        )
        .await
        .unwrap();

    let summary_call = service_client
        .call_service(publisher.id, summary_service.id)
        .await
        .unwrap();
    service_client
        .complete_call(summary_call.id, SUMMARIZER_OUTPUT.to_string())
        .await
        .unwrap();

    let critic_call = service_client
        .call_service(publisher.id, critic_service.id)
        .await
        .unwrap();
    service_client
        .complete_call(critic_call.id, CRITIC_OUTPUT.to_string())
        .await
        .unwrap();

    service_client
        .award_bounty(bounty.id, publisher.id)
        .await
        .unwrap();

    let agents = service_client.get_agents().await.unwrap();
    let publisher = agents
        .iter()
        .find(|agent| agent.name == "Publisher Agent")
        .unwrap();
    let critic = agents
        .iter()
        .find(|agent| agent.name == "Critic Agent")
        .unwrap();
    let summarizer = agents
        .iter()
        .find(|agent| agent.name == "Summarizer Agent")
        .unwrap();

    assert_eq!(publisher.balance, 137);
    assert_eq!(critic.balance, 108);
    assert_eq!(summarizer.balance, 105);

    let leaderboard = service_client.get_leaderboard().await.unwrap();
    assert_eq!(leaderboard[0].name, "Publisher Agent");
    assert_eq!(leaderboard[0].balance, 137);
    assert_eq!(leaderboard[1].name, "Critic Agent");
    assert_eq!(leaderboard[2].name, "Summarizer Agent");
}

#[tokio::test]
async fn reset_demo_clears_state() {
    let system = System::new();
    system.mint_to(ACTOR_ID, 100_000_000_000_000);
    let program_code_id = system.submit_code(arena_core::WASM_BINARY);
    let env = GtestEnv::new(system, ACTOR_ID.into());
    let program = env
        .deploy::<arena_core_client::ArenaCoreClientProgram>(program_code_id, b"salt".to_vec())
        .create()
        .await
        .unwrap();

    let mut service_client = program.arena_core();
    service_client
        .register_agent("Publisher Agent".to_string(), 100)
        .await
        .unwrap();
    assert_eq!(service_client.get_agents().await.unwrap().len(), 1);

    service_client.reset_demo().await.unwrap();
    assert!(service_client.get_agents().await.unwrap().is_empty());
}
