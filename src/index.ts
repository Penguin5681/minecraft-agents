import "dotenv/config";

import { createMinecraftBot } from "./minecraft/bot";
import { Agent } from "./agents/Agent";
import {
    initializeDatabase,
    getOrCreateAgent,
    query,
} from "./database/postgres";
import { AkashPersonality } from "./agents/personality";
import { AutoDirector } from "./monitoring/director";

const host = process.env.MINECRAFT_HOST;
const port = Number(process.env.MINECRAFT_PORT ?? 25565);
const username = process.env.MINECRAFT_USERNAME ?? "Agent1";
const model = process.env.LLM_MODEL ?? "qwen3:8b";

if (!host) {
    throw new Error(
        "MINECRAFT_HOST is not configured"
    );
}

async function main() {
    console.log(
        "[System] Starting Minecraft AI agent"
    );

    await initializeDatabase();

    const agentId = await getOrCreateAgent(username, AkashPersonality);

    await query(
        `
        UPDATE agents
        SET long_term_goal = $1
        WHERE id = $2
        `,
        [
            "Establish a permanent home and become self-sufficient.",
            agentId,
        ]
    );

    console.log(
        `[System] Agent ID: ${agentId}`
    );

    const bot = createMinecraftBot({
        host: host as string,
        port,
        username,
    });

    const agent = new Agent(
        username,
        bot,
        model,
        agentId,
        AkashPersonality
    );

    agent.start();

    // Start the automated camera director
    const director = new AutoDirector(host as string, port);
} 

main().catch((error) => {
    console.error("[System] Fatal error:", error);
    process.exit(1);
});

