# Minecraft Autonomous Agent Architecture & Roadmap

This document outlines the master plan to transition the agent from a "reactive script" to a fully autonomous, survival-capable AI that doesn't get stuck in death loops and can establish a real presence in the world.

## Phase 1: Foundation & Perception (Mostly Complete)
- [x] Connect LLM (Qwen3:8b) to Mineflayer.
- [x] Establish a basic short-term memory system (PostgreSQL).
- [x] Create a `WorldObservation` pipeline (Self, Entities, Players, Blocks).
- [x] Create a strict decision loop (Observe -> Think -> Plan -> Execute).
- [x] Give the agent a persistent Personality and Long-Term Goal.
- [x] Build Primitive Actions (`move_to`, `break_block`, `place_block`, `attack_entity`).
- [x] Implement the first Macro Action (`gather_resource`).
- [x] Add basic error handling and retry mechanisms to prevent infinite hanging.

## Phase 2: Survival & Reflexes (Fixing the "Dumb" Death Loops)
*The LLM takes 5-10 seconds to think. If a zombie attacks, the agent cannot wait 10 seconds to decide to run. It needs instinctual reflexes.*
- [x] **Implement Auto-Respawn:** Catch the Mineflayer `death` event and automatically click respawn so the bot isn't stuck on the death screen.
- [x] **Death Memory (Danger Zones):** When the agent dies, inject a high-priority, permanent memory: *"I died at X, Y, Z by [Cause]. This is a highly dangerous area."* Tell the LLM to avoid danger zones unless heavily armed.
- [x] **Danger Perception:** Add `isUnderAttack`, `healthDepleting`, and `nearbyHostileMobs` specifically to the top of the `WorldObservation` so the LLM immediately realizes it's in combat.
- [x] **Subconscious Reflexes (TypeScript Override):** If health drops below 40% and a hostile mob is nearby, bypass the LLM entirely. Fire a hardcoded `flee_to_safety` function in TypeScript that uses the pathfinder to sprint away and dig a 3-deep hole to hide in until health regenerates.
- [x] **Auto-Eat Reflex:** Do not make the LLM waste a turn deciding to eat. If hunger drops below 14, a background TypeScript reflex should automatically pause the current action, equip food, eat it, and resume the action.

## Phase 3: Advanced Macro Actions (The "Worker" Layer)
*The LLM should never micromanage the UI. We need to build these advanced skills in `actions.ts`.*
- [x] **`craft_item(itemName)`:** 
  - Check inventory for ingredients.
  - If a crafting table is needed, check if one is nearby. If not, place one.
  - Navigate to the table, use the Mineflayer crafting API, collect the item.
  - Break the crafting table and take it back.
- [x] **`smelt_items(itemName, fuelName)`:**
  - Place a furnace.
  - Insert fuel and raw items.
  - Wait for smelting to finish (listening to window events).
  - Extract items, break furnace, collect.
- [ ] **`equip_best_gear()`:** Automatically equip the highest tier armor and weapons in the inventory.
- [x] **`sleep()`:** Find a bed, pathfind to it, right-click, wait for morning.

## Phase 4: True Knowledge & Spatial Memory (RAG)
*Currently, the agent forgets where it put its house after 10 turns. We must fix this.*
- [ ] **Recipe Knowledge Base:** The LLM doesn't memorize every Minecraft recipe. Give it a RAG tool: `query_recipe("iron_pickaxe")` that returns the exact ingredients needed before it formulates a plan.
- [ ] **Spatial Memory Database:** Add a new table in Postgres `spatial_memories` (e.g., `"Base", X:100, Y:64, Z:-50`).
- [x] **Vector Search (Semantic Memory):** Use `pgvector` to store all historical memories. When the agent is hungry, it queries the database for "food" and retrieves coordinates of animals it saw 3 hours ago.
- [ ] **Memory Reflection:** Once every in-game day, summarize the agent's 100 recent memories into 3 "Core Lessons" (e.g., "Skeletons shoot arrows from afar, I must use blocks for cover").

## Phase 5: Multi-Agent Society
- [x] Spawn 3-5 agents with different personalities simultaneously.
- [ ] Implement `chat` and `whisper` to allow agents to coordinate (e.g., "Akash, I am mining stone. Can you bring me food?").
- [ ] Implement `give_item` so agents can share resources.
- [x] Collaborative building (One agent gathers, one agent places blueprints).

## Phase 7: Granular Action Mechanics
- [x] Integrate advanced block interaction schemas (Containers, generic air-clicks)
- [x] Integrate precise inventory indexing actions (move_slot, drop_slot)
- [x] Add combat cooldown and mount controls to schema
- [x] Server-side container state support

## Phase 6: Monitoring & Livestreaming (The Spectator System)
*To showcase the AI society, we need an automated camera system that can livestream the agents' activities to YouTube, switching perspectives dynamically.*
- [ ] **Spectator Bot (Camera Man):** Create a dedicated, invisible Mineflayer bot (or a server-side mod/plugin) in spectator mode whose sole job is to fly around and spectate the AI agents.
- [ ] **Cinematic Controls:** Implement an external control panel (Web UI or Discord Bot) to manually switch the spectator's target, adjust camera angles, and control FOV.
- [ ] **Auto-Director Mode:** Write a script for the Spectator Bot to automatically detect "interesting" events (e.g., combat, building, two agents talking) and seamlessly teleport to and orbit those agents.
- [ ] **Livestream Integration:** Use OBS or FFmpeg on the host machine to capture the spectator client's window and stream it directly to YouTube. Add an overlay showing the currently spectated agent's name, current goal, and recent thoughts.

---
### Immediate Next Steps (To solve your current problem):
1. Catch the `death` event and log the exact coordinates of death as a high-priority "avoid" memory.
2. Build the `flee_to_safety` override reflex in TypeScript.
3. Add an `auto-eat` reflex in TypeScript.