import { query } from "../database/postgres";
import mineflayer from "mineflayer";

export class AutoDirector {
    private bot: mineflayer.Bot;
    private currentTarget: string | null = null;
    private cameraAccountName = "Camera"; // The name of the client running on your laptop

    constructor(host: string, port: number) {
        // The Director is an invisible bot that just issues commands
        this.bot = mineflayer.createBot({
            host,
            port,
            username: "AutoDirector",
        });

        this.bot.once("spawn", () => {
            console.log("[Director] Online and watching.");
            this.bot.chat("/gamemode spectator"); // Ensure director is invisible
            this.startDirecting();
        });
    }

    private async startDirecting() {
        setInterval(async () => {
            await this.evaluateScenes();
        }, 10000); // Check for a more interesting camera angle every 10 seconds
    }

    private async evaluateScenes() {
        // Query the database to find the most "interesting" agent right now
        // Priority 1: Agents who recently recorded a "danger" or "failure" memory
        // Priority 2: Agents who just completed a goal
        // Priority 3: Random agent
        
        const recentMemories = await query<{ agent_name: string, memory_type: string }>(`
            SELECT a.name as agent_name, m.memory_type 
            FROM memories m
            JOIN agents a ON m.agent_id = a.id
            WHERE m.created_at > NOW() - INTERVAL '15 seconds'
            ORDER BY m.importance DESC
            LIMIT 1
        `);

        let newTarget = this.currentTarget;

        if (recentMemories.length > 0) {
            const hotAgent = recentMemories[0].agent_name;
            const event = recentMemories[0].memory_type;
            
            if (this.currentTarget !== hotAgent) {
                console.log(`[Director] CUT TO: ${hotAgent} (Event: ${event})`);
                newTarget = hotAgent;
            }
        } else if (!this.currentTarget) {
            // Pick a random agent if we have no target
            const agents = await query<{ name: string }>(`SELECT name FROM agents LIMIT 1`);
            if (agents.length > 0) {
                newTarget = agents[0].name;
            }
        }

        // Execute the camera cut
        if (newTarget && newTarget !== this.currentTarget) {
            this.currentTarget = newTarget;
            
            // The /spectate command locks the Camera account's view exactly to the agent's eyes
            this.bot.chat(`/spectate ${this.currentTarget} ${this.cameraAccountName}`);
            
            // Alternative cinematic view: 
            // Teleport the camera slightly above and behind the agent
            // this.bot.chat(`/execute as ${this.currentTarget} at @s run tp ${this.cameraAccountName} ^ ^3 ^-4 facing entity @s`);
        }
    }
}
