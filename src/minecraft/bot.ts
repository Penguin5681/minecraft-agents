import mineflayer, { Bot } from "mineflayer";
import { pathfinder, Movements } from "mineflayer-pathfinder";

export interface MinecraftBotConfig {
    host: string;
    port: number;
    username: string;
}

export function createMinecraftBot(
    config: MinecraftBotConfig
): Bot {
    const bot = mineflayer.createBot({
        host: config.host,
        port: config.port,
        username: config.username,
    });

    bot.loadPlugin(pathfinder);

    bot.once("spawn", () => {
        console.log(
            `[Minecraft] ${config.username} spawned`
        );
        const defaultMove = new Movements(bot);
        // Allow the bot to place blocks and break blocks when pathfinding
        defaultMove.canDig = true;
        defaultMove.allow1by1towers = true;
        bot.pathfinder.setMovements(defaultMove);
    });

    bot.on("error", (error) => {
        console.error("[Minecraft] Error:", error);
    });

    bot.on("kicked", (reason) => {
        console.error("[Minecraft] Kicked:", reason);
    });

    bot.on("end", () => {
        console.log("[Minecraft] Disconnected");
    });

    bot.on("chat", (username, message) => {
        console.log(
            `[Chat] ${username}: ${message}`
        );
    });

    return bot;
}
