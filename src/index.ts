import "dotenv/config";

import { createMinecraftBot } from "./minecraft/bot";
import { Agent } from "./agents/Agent";
import {
    initializeDatabase,
    getOrCreateAgent,
    query,
} from "./database/postgres";
import { AdityaPersonality, AkashPersonality, HarshitaPersonality, MayankPersonality } from "./agents/personality";
import { AutoDirector } from "./monitoring/director";

const host = process.env.MINECRAFT_HOST;
const port = Number(process.env.MINECRAFT_PORT ?? 25565);
const model = process.env.LLM_MODEL ?? "qwen3:8b";

if (!host) {
    throw new Error(
        "MINECRAFT_HOST is not configured"
    );
}

const AGENT_ROSTER = [
    {
        name: "Akash",
        personality: AkashPersonality,
        goal: "Explore the world, map out biomes, and gather scattered resources to establish a permanent home."
    },
    {
        name: "Harshita",
        personality: HarshitaPersonality,
        goal: "Chop wood, mine stone, and build a massive fortified girly castle for the group."
    },
    {
        name: "Mayank",
        personality: MayankPersonality,
        goal: "Hunt hostile mobs relentlessly to collect string, bones, and gunpowder to protect the others."
    },
        {
        name: "Aditya",
        personality: AdityaPersonality,
        goal: "Craft tools, armor, gather rare resources like gold and dia"
    }
];

// Keep track of active agents so we can gracefully shut them down
const activeAgents: Agent[] = [];
let director: AutoDirector | null = null;

async function main() {
    console.log("[System] Starting Minecraft AI agents");

    await initializeDatabase();

    for (const config of AGENT_ROSTER) {
        console.log(`[System] Spawning ${config.name}...`);
        
        const agentId = await getOrCreateAgent(config.name, config.personality);

        await query(
            `UPDATE agents SET long_term_goal = $1 WHERE id = $2`,
            [config.goal, agentId]
        );

        const bot = createMinecraftBot({
            host: host as string,
            port,
            username: config.name,
        });

        const agent = new Agent(
            config.name,
            bot,
            model,
            agentId,
            config.personality
        );

        activeAgents.push(agent);
        agent.start();

        // Stagger their logins so the Minecraft server doesn't kick them for packet spam
        await new Promise(resolve => setTimeout(resolve, 5000));
    }

    // Start the automated camera director after agents are spawned
    director = new AutoDirector(host as string, port);
}

// Graceful shutdown handling
process.on('SIGINT', () => {
    console.log("\n[System] Shutting down safely...");
    console.log("[System] Goodbye!");
    process.exit(0);
});

main().catch((error) => {
    console.error("[System] Fatal error:", error);
    process.exit(1);
});

