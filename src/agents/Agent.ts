import { Bot } from "mineflayer";
import { MemoryManager } from "./memory";
import {
    WorldObservation,
    Position,
    InventoryItem,
    NearbyEntity,
    NearbyPlayer,
} from "./observation";
import { ActionExecutor } from "../minecraft/actions";
import { LLM, AgentDecision } from "../ai/llm";
import { plan } from "../ai/planner";
import { Personality } from "./personality";
import { recordGoal, updateGoalStatus, query } from "../database/postgres";

export class Agent {
    private readonly actions: ActionExecutor;
    private readonly llm: LLM;
    private readonly memory: MemoryManager;

    private thinking = false;

    constructor(
        public readonly name: string,
        private readonly bot: Bot,
        model: string,
        private readonly agentId: string,
        private readonly personality: Personality
    ) {
        this.actions = new ActionExecutor(bot);
        this.llm = new LLM(model);
        this.memory = new MemoryManager(agentId);
    }

    start(): void {
        console.log(`[Agent:${this.name}] Starting`);

        this.bot.once("spawn", async () => {
            console.log(`[Agent:${this.name}] Online`);

            await this.memory.remember(
                "system",
                `I spawned into the Minecraft world at ${this.bot.entity.position.x.toFixed(
                    1
                )}, ${this.bot.entity.position.y.toFixed(
                    1
                )}, ${this.bot.entity.position.z.toFixed(1)}.`,
                0.8
            );

            this.startAgentLoop();
        });
    }

    private createObservation(): WorldObservation {
        const position: Position = {
            x: Number(this.bot.entity.position.x.toFixed(2)),
            y: Number(this.bot.entity.position.y.toFixed(2)),
            z: Number(this.bot.entity.position.z.toFixed(2)),
        };

        const inventory: InventoryItem[] = this.bot.inventory
            .items()
            .map((item) => ({
                name: item.name,
                count: item.count,
            }));

        const nearbyPlayers: NearbyPlayer[] = Object.values(
            this.bot.players
        )
            .filter((player) => {
                if (!player.entity) return false;
                if (player.username === this.name) return false;

                return (
                    this.bot.entity.position.distanceTo(
                        player.entity.position
                    ) <= 32
                );
            })
            .map((player) => ({
                name: player.username,
                distance: Number(
                    this.bot.entity.position
                        .distanceTo(player.entity!.position)
                        .toFixed(2)
                ),
                position: {
                    x: Number(player.entity!.position.x.toFixed(2)),
                    y: Number(player.entity!.position.y.toFixed(2)),
                    z: Number(player.entity!.position.z.toFixed(2)),
                },
            }));

        const nearbyEntities: NearbyEntity[] = Object.values(
            this.bot.entities
        )
            .filter((entity) => {
                if (!entity.position) return false;

                return (
                    this.bot.entity.position.distanceTo(
                        entity.position
                    ) <= 16
                );
            })
            .map((entity) => ({
                name: entity.name ?? entity.type,
                distance: Number(
                    this.bot.entity.position
                        .distanceTo(entity.position)
                        .toFixed(2)
                ),
                position: {
                    x: Number(entity.position.x.toFixed(2)),
                    y: Number(entity.position.y.toFixed(2)),
                    z: Number(entity.position.z.toFixed(2)),
                },
            }));

        const blocks = this.bot.findBlocks({
            matching: (b) => b.name !== "air" && b.name !== "cave_air" && b.name !== "water" && b.name !== "lava" && b.name !== "grass_block" && b.name !== "dirt" && b.name !== "stone" && b.name !== "sand" && b.name !== "bedrock" && b.name !== "tall_grass" && b.name !== "grass",
            maxDistance: 16,
            count: 50,
        });

        const nearbyBlocks = blocks.map((pos) => {
            const b = this.bot.blockAt(pos);
            return {
                name: b ? b.name : "unknown",
                distance: Number(this.bot.entity.position.distanceTo(pos).toFixed(2)),
                position: {
                    x: pos.x,
                    y: pos.y,
                    z: pos.z
                }
            };
        }).sort((a, b) => a.distance - b.distance).slice(0, 20); // only keep closest 20 interesting blocks

        return {
            timestamp: Date.now(),

            self: {
                position,
                health: this.bot.health,
                hunger: this.bot.food,
                inventory,
                equipment: {
                    hand: this.bot.inventory.slots[this.bot.getEquipmentDestSlot('hand')]?.name ?? null
                }
            },

            nearbyPlayers,
            nearbyEntities,
            nearbyBlocks,

            world: {
                timeOfDay: this.bot.time.timeOfDay,
                dimension: this.bot.game.dimension,
            },
        };
    }

    private async startAgentLoop(): Promise<void> {
        console.log(
            `[Agent:${this.name}] Autonomous loop started`
        );

        const rows = await query<{ long_term_goal: string }>(
            `SELECT long_term_goal FROM agents WHERE id = $1`,
            [this.agentId]
        );
        const longTermGoal = rows[0]?.long_term_goal ?? "Survive and thrive.";

        while (this.bot.player && this.bot.entity) {
            if (this.thinking) {
                await this.wait(1000);
                continue;
            }

            let goalId: string | undefined;
            let actionFailed = false;
            let currentGoal = "unknown";
            
            try {
                    this.thinking = true;

                    const observation = this.createObservation();

                    console.log(
                        `[Agent:${this.name}] Thinking...`
                    );

                    const memories =
                        await this.memory.recent(10);

                    const memoryText = memories.map(
                        (memory) =>
                            `[${memory.memoryType}] ${memory.content}`
                    );

                    const decision =
                        await this.llm.decide(observation, memoryText, this.personality, longTermGoal);
                    currentGoal = decision.goal;

                    console.log(
                        `[Agent:${this.name}] Decision:`,
                        decision
                    );

                    goalId = await recordGoal(this.agentId, decision.goal, decision.reasoning);

                    await this.memory.remember(
                        "decision",
                        `I decided to pursue the goal "${decision.goal}". Reason: ${decision.reasoning}`,
                        0.6,
                        {
                            goal: decision.goal,
                        }
                    );

                    const actions = plan(decision, observation);

                    for (const action of actions) {
                        await this.actions.execute(action);
                    }

                    if (goalId) {
                        await updateGoalStatus(goalId, "completed");
                    }

                    console.log(
                        `[Agent:${this.name}] Action complete`
                    );
                } catch (error) {
                    actionFailed = true;
                    const errorMsg = (error as Error).message;
                    console.error(
                        `[Agent:${this.name}] Agent loop error:`,
                        errorMsg
                    );
                    if (goalId) {
                        await updateGoalStatus(goalId, "failed");
                    }
                    await this.memory.remember(
                        "failure",
                        `My plan for "${currentGoal}" failed because: ${errorMsg}`,
                        0.8
                    );
                } finally {
                    this.thinking = false;
                }

                let waitTime = 5000;
                
                // Dynamic wait based on context
                const hasDanger = this.bot.entities && Object.values(this.bot.entities).some(
                    e => e.type === 'hostile' && this.bot.entity.position.distanceTo(e.position) < 10
                );
                
                if (hasDanger) {
                    waitTime = 1000;
                } else if (actionFailed) {
                    waitTime = 2000; // Retry quickly if action failed
                } else if (this.bot.pathfinder.isMoving()) {
                    waitTime = 5000;
                } else {
                    waitTime = 5000; // Normal exploration (reduced from 30s so the agent is active)
                }

                await this.wait(waitTime);
        }
    }

    private async wait(ms: number): Promise<void> {
        await new Promise((resolve) =>
            setTimeout(resolve, ms)
        );
    }
}
