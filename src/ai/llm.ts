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
{ "type": "move_to", "position": { "x": 0, "y": 0, "z": 0 } }
{ "type": "move_to_entity", "entityName": "cow" } (Use to approach animals, monsters, or dropped 'item's to pick them up)
{ "type": "attack_entity", "entityName": "cow" } (Will chase and attack the entity until it is dead)
{ "type": "eat" }
{ "type": "break_block", "position": { "x": 0, "y": 0, "z": 0 } } (Automatically moves into range before breaking)
{ "type": "place_block", "position": { "x": 0, "y": 0, "z": 0 }, "blockName": "dirt" }
{ "type": "equip_item", "itemName": "stone_sword" }
{ "type": "craft_item", "itemName": "oak_planks", "count": 1 }
{ "type": "wait", "durationMs": 1000 }
{ "type": "look_at", "position": { "x": 0, "y": 0, "z": 0 } }
{ "type": "jump" }
{ "type": "chat", "message": "hello" }

Return ONLY JSON:

{
    "goal": "...",
    "reasoning": "short explanation",
    "plan": [
        { "type": "move_to_entity", "entityName": "cow" },
        { "type": "attack_entity", "entityName": "cow" }
    ]
}
`;
    }
}
