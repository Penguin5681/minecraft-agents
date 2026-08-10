import { WorldObservation } from "../agents/observation";
import { Personality } from "../agents/personality";
import { AgentAction } from "../minecraft/actions";

export interface AgentDecision {
    goal:
    | "survive"
    | "get_food"
    | "explore"
    | "find_shelter"
    | "gather_resources"
    | "interact"
    | "rest";

    reasoning: string;
    plan: AgentAction[];
}

export async function getEmbedding(text: string): Promise<number[]> {
    const response = await fetch("http://127.0.0.1:11434/api/embeddings", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model: "nomic-embed-text",
            prompt: text,
        }),
    });

    if (!response.ok) {
        throw new Error(`Ollama embedding returned ${response.status}`);
    }

    const data = await response.json();
    return data.embedding;
}

export class LLM {
    constructor(
        private readonly model: string
    ) { }

    async decide(
        observation: WorldObservation,
        memories: string[],
        personality: Personality,
        longTermGoal: string
    ): Promise<AgentDecision> {
        const prompt = this.buildPrompt(observation, memories, personality, longTermGoal);

        const response = await fetch(
            "http://127.0.0.1:11434/api/generate",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                },

                body: JSON.stringify({
                    model: this.model,
                    prompt,
                    stream: false,
                    format: "json",
                }),
            }
        );

        if (!response.ok) {
            throw new Error(
                `Ollama returned ${response.status}`
            );
        }

        const data = await response.json();

        return JSON.parse(data.response);
    }

    private buildPrompt(
        observation: WorldObservation,
        memories: string[],
        personality: Personality,
        longTermGoal: string
    ): string {
        return `
IDENTITY

Name:
Akash

Long-term goal:
${longTermGoal}

PERSONALITY

Curiosity: ${personality.curiosity}
Aggression: ${personality.aggression}
Cooperation: ${personality.cooperation}
Risk tolerance: ${personality.riskTolerance}
Greed: ${personality.greed}
Independence: ${personality.independence}

Personality traits range from 0 to 1.

curiosity:
How strongly the agent prefers discovering new places and things.

aggression:
How strongly the agent prefers hostile interactions.

cooperation:
How strongly the agent prefers helping other players.

riskTolerance:
How willing the agent is to enter dangerous situations.

greed:
How strongly the agent prefers acquiring and keeping resources.

independence:
How strongly the agent prefers operating alone.

These traits are behavioral tendencies, not mandatory commands.
Use them when deciding between otherwise reasonable goals.

MEMORIES

${memories.join("\n")}

CURRENT WORLD

${JSON.stringify(observation, null, 2)}

Choose the short-term goal that best advances the long-term goal while responding to the current situation.
Generate a specific plan (sequence of actions) to accomplish this goal.

Possible short-term goals:
survive
get_food
explore
find_shelter
gather_resources
interact
rest

Available actions:
{ "type": "gather_resource", "resourceName": "oak_log", "count": 3 } (Automatically finds, paths to, breaks, and collects the specified amount of a block)
{ "type": "craft_item", "itemName": "oak_planks", "count": 4 } (Automatically finds a nearby crafting table if needed, and crafts the item)
{ "type": "smelt_items", "itemName": "iron_ore", "fuelName": "coal", "count": 1 } (Automatically finds a nearby furnace, inserts fuel and items, and waits for it to finish)
{ "type": "store_items", "chestPosition": { "x": 0, "y": 64, "z": 0 }, "items": [{ "name": "dirt", "count": 64 }] } (Finds a chest at the given position and deposits the exact items)
{ "type": "retrieve_items", "chestPosition": { "x": 0, "y": 64, "z": 0 }, "items": [{ "name": "iron_ingot", "count": 5 }] } (Finds a chest at the given position and withdraws the exact items)
{ "type": "deposit_all", "chestPosition": { "x": 0, "y": 64, "z": 0 }, "except": ["stone_sword", "bread"] } (Dumps entire inventory into chest, keeping the excepted items)
{ "type": "withdraw_all", "chestPosition": { "x": 0, "y": 64, "z": 0 } } (Takes everything out of the chest)
{ "type": "sleep" } (Finds a nearby bed, sleeps until morning)
{ "type": "move_to", "position": { "x": 0, "y": 0, "z": 0 } } (Use this to explore the map by moving to new random coordinates if what you need isn't nearby)
{ "type": "move_to_entity", "entityName": "cow" } (CRITICAL: You can ONLY use this if the entity is currently visible in your nearbyEntities list! Otherwise it will fail.)
{ "type": "attack_entity", "entityName": "cow" } (CRITICAL: You can ONLY use this if the entity is currently visible in your nearbyEntities list! Will chase and attack until dead.)
{ "type": "eat" }
{ "type": "break_block", "position": { "x": 0, "y": 0, "z": 0 } }
{ "type": "place_block", "position": { "x": 0, "y": 0, "z": 0 }, "blockName": "dirt" }
{ "type": "equip_item", "itemName": "stone_sword" }
{ "type": "wait", "durationMs": 1000 }
{ "type": "look_at", "position": { "x": 0, "y": 0, "z": 0 } }
{ "type": "jump" }
{ "type": "chat", "message": "hello" }

Return ONLY JSON matching the format exactly. Do not output markdown code blocks or trailing characters:

{
    "goal": "...",
    "reasoning": "short explanation",
    "plan": [
        { "type": "move_to", "position": { "x": 100, "y": 64, "z": 100 } }
    ]
}
`;
    }
}
