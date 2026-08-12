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
import { goals } from "mineflayer-pathfinder";

export class Agent {
    private readonly actions: ActionExecutor;
    private readonly llm: LLM;
    private readonly memory: MemoryManager;

    private thinking = false;
    private previousHealth = 20;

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

            this.bot.on("death", async () => {
                console.log(`[Agent:${this.name}] Died!`);
                if (this.bot.entity && this.bot.entity.position) {
                    await this.memory.remember(
                        "danger",
                        `I died at X:${this.bot.entity.position.x.toFixed(1)}, Y:${this.bot.entity.position.y.toFixed(1)}, Z:${this.bot.entity.position.z.toFixed(1)}. This area is highly dangerous!`,
                        1.0 // Max importance
                    );
                }
            });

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

        const hostilesNearby = nearbyEntities.some(e => ['zombie', 'skeleton', 'creeper', 'spider', 'husk', 'drowned', 'phantom', 'enderman', 'witch'].includes(e.name) && e.distance < 10);
        const healthDepleting = this.bot.health < this.previousHealth;
        this.previousHealth = this.bot.health;
        const isUnderAttack = healthDepleting || hostilesNearby;

        return {
            timestamp: Date.now(),

            self: {
                position,
                health: this.bot.health,
                hunger: this.bot.food,
                inventory,
                equipment: {
                    hand: this.bot.inventory.slots[this.bot.getEquipmentDestSlot('hand')]?.name ?? null
                },
                isUnderAttack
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
            // --- Subconscious Reflexes ---
            
            // 1. Auto-Eat Reflex
            if (this.bot.food < 14) {
                const food = this.bot.inventory.items().find(i => 
                    ["bread", "cooked_beef", "cooked_porkchop", "cooked_chicken", "apple", "carrot", "baked_potato", "sweet_berries", "beef", "porkchop", "mutton"].includes(i.name)
                );
                
                if (food) {
                    console.log(`[Agent:${this.name}] Reflex: Auto-eating ${food.name}`);
                    try {
                        await this.bot.equip(food, "hand");
                        await this.bot.consume();
                    } catch (e) {}
                    continue; // Skip LLM cycle, re-evaluate after eating
                }
            }

            // 2. Flee Reflex
            const hostiles = Object.values(this.bot.entities).filter(
                e => ['zombie', 'skeleton', 'creeper', 'spider', 'husk', 'drowned', 'phantom'].includes(e.name ?? '') && 
                e.position && this.bot.entity.position.distanceTo(e.position) < 15
            );
            
            if (this.bot.health <= 10 && hostiles.length > 0) {
                console.log(`[Agent:${this.name}] Reflex: Low health & enemies nearby! Fleeing!`);
                try {
                    // Stop any current pathfinding
                    this.bot.pathfinder.stop();

                    // Find closest hostile and run in the opposite direction
                    const closest = hostiles.sort((a, b) => this.bot.entity.position.distanceTo(a.position) - this.bot.entity.position.distanceTo(b.position))[0];
                    const dx = this.bot.entity.position.x - closest.position.x;
                    const dz = this.bot.entity.position.z - closest.position.z;
                    const mag = Math.sqrt(dx*dx + dz*dz) || 1;
                    
                    const runX = this.bot.entity.position.x + (dx/mag) * 20;
                    const runZ = this.bot.entity.position.z + (dz/mag) * 20;
                    
                    const fleeGoal = new goals.GoalXZ(Math.floor(runX), Math.floor(runZ));
                    
                    await this.bot.pathfinder.goto(fleeGoal);
                } catch (e) {
                    // Ignore pathfinder errors during flee
                }
                
                await this.wait(2000);
                continue; // Skip LLM cycle, re-evaluate safety
            }

            // --- End Reflexes ---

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

                    const recentMemories = await this.memory.recent(5);
                    const coreMemories = await this.memory.important(3);
                    
                    const searchContext = `My goal is ${longTermGoal}. I am at X: ${Math.floor(observation.self.position.x)}, Y: ${Math.floor(observation.self.position.y)}, Z: ${Math.floor(observation.self.position.z)}. I see: ${observation.nearbyEntities.map(e=>e.name).join(', ')} and ${observation.nearbyBlocks.map(b=>b.name).join(', ')}`;
                    const semanticMemories = await this.memory.searchSemantic(searchContext, 5);

                    const allMemories = new Map<number, any>();
                    [...coreMemories, ...recentMemories, ...semanticMemories].forEach(m => allMemories.set(m.id, m));

                    const memoryText = Array.from(allMemories.values()).map(
                        (memory) => `[${memory.memoryType}] ${memory.content}`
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
