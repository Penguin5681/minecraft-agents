import { Bot } from "mineflayer";
import { goals } from "mineflayer-pathfinder";
import { Vec3 } from "vec3";

export interface Position {
    x: number;
    y: number;
    z: number;
}

export type AgentAction =
    | {
        type: "move_to";
        position: Position;
    }
    | {
        type: "move_to_entity";
        entityName: string;
    }
    | {
        type: "attack_entity";
        entityName: string;
    }
    | {
        type: "eat";
    }
    | {
        type: "look_at";
        position: Position;
    }
    | {
        type: "jump";
    }
    | {
        type: "chat";
        message: string;
    }
    | {
        type: "wait";
        durationMs: number;
    }
    | {
        type: "break_block";
        position: Position;
    }
    | {
        type: "place_block";
        position: Position;
        blockName: string;
    }
    | {
        type: "equip_item";
        itemName: string;
    }
    | {
        type: "craft_item";
        itemName: string;
        count?: number;
    };

export class ActionExecutor {
    constructor(private readonly bot: Bot) { }

    async execute(action: AgentAction): Promise<void> {
        console.log(
            `[Action] ${this.bot.username}:`,
            JSON.stringify(action)
        );

        switch (action.type) {
            case "move_to":
                await this.moveTo(action.position);
                break;

            case "look_at":
                await this.lookAt(action.position);
                break;

            case "jump":
                await this.jump();
                break;

            case "chat":
                this.chat(action.message);
                break;

            case "wait":
                await this.wait(action.durationMs);
                break;

            case "move_to_entity":
                await this.moveToEntity(action.entityName);
                break;

            case "attack_entity":
                await this.attackEntity(action.entityName);
                break;

            case "eat":
                await this.eat();
                break;

            case "break_block":
                await this.breakBlock(action.position);
                break;

            case "place_block":
                await this.placeBlock(action.position, action.blockName);
                break;

            case "equip_item":
                await this.equipItem(action.itemName);
                break;

            case "craft_item":
                await this.craftItem(action.itemName, action.count);
                break;

            default:
                throw new Error(
                    `Unsupported action: ${String(action)}`
                );
        }
    }

    private async eat(): Promise<void> {
        const food = this.bot.inventory
            .items()
            .find((item) =>
                [
                    "bread",
                    "cooked_beef",
                    "cooked_porkchop",
                    "cooked_chicken",
                    "apple",
                    "carrot",
                    "baked_potato",
                ].includes(item.name)
            );

        if (!food) {
            throw new Error("No edible food available");
        }

        await this.bot.equip(food, "hand");
        await this.bot.consume();
    }

    private findNearestEntity(name: string) {
        const entities = Object.values(this.bot.entities);

        let closest = null;
        let closestDistance = Infinity;

        for (const entity of entities) {
            if (!entity.position) continue;

            const entityIdentifier = entity.name ?? entity.type;
            if (entityIdentifier !== name) continue;

            const distance =
                this.bot.entity.position.distanceTo(
                    entity.position
                );

            if (distance < closestDistance) {
                closest = entity;
                closestDistance = distance;
            }
        }

        return closest;
    }

    private async attackEntity(
        entityName: string
    ): Promise<void> {
        const entity = this.findNearestEntity(entityName);

        if (!entity) {
            throw new Error(
                `Could not find entity: ${entityName}`
            );
        }

        let attempts = 0;
        while (entity && entity.isValid && attempts < 20) {
            attempts++;

            if (!entity.position) break;

            const distance = this.bot.entity.position.distanceTo(entity.position);

            if (distance > 4) {
                try {
                    const goal = new goals.GoalNear(
                        entity.position.x,
                        entity.position.y,
                        entity.position.z,
                        2
                    );
                    await this.bot.pathfinder.goto(goal);
                } catch (error) {
                    console.warn(`[Action] Failed to chase ${entityName}:`, (error as Error).message);
                    break;
                }
            }

            if (this.bot.entity.position.distanceTo(entity.position) <= 4) {
                await this.bot.lookAt(entity.position, true);
                this.bot.attack(entity);
            }

            // Wait a short time between hits for weapon cooldown
            await new Promise((resolve) => setTimeout(resolve, 600));
        }
    }

    private async moveToEntity(
        entityName: string
    ): Promise<void> {
        const entity = this.findNearestEntity(entityName);

        if (!entity) {
            throw new Error(
                `Could not find entity: ${entityName}`
            );
        }

        if (!entity.position) {
            throw new Error(
                `Entity has no position: ${entityName}`
            );
        }

        const goal = new goals.GoalNear(
            entity.position.x,
            entity.position.y,
            entity.position.z,
            2
        );

        await this.bot.pathfinder.goto(goal);
    }

    private async moveTo(position: Position): Promise<void> {
        try {
            const goal = new goals.GoalNear(
                Math.floor(position.x),
                Math.floor(position.y),
                Math.floor(position.z),
                1
            );
            await this.bot.pathfinder.goto(goal);
        } catch (error) {
            console.warn(`[Action] move_to failed, falling back to GoalXZ:`, error);
            const fallbackGoal = new goals.GoalXZ(
                Math.floor(position.x),
                Math.floor(position.z)
            );
            await this.bot.pathfinder.goto(fallbackGoal);
        }
    }

    private async lookAt(position: Position): Promise<void> {
        await this.bot.lookAt(
            new Vec3(position.x, position.y, position.z),
            true
        );
    }

    private async jump(): Promise<void> {
        this.bot.setControlState("jump", true);

        await new Promise((resolve) => setTimeout(resolve, 500));

        this.bot.setControlState("jump", false);
    }

    private chat(message: string): void {
        this.bot.chat(message);
    }

    private async wait(durationMs: number): Promise<void> {
        await new Promise((resolve) =>
            setTimeout(resolve, durationMs)
        );
    }

    private async breakBlock(position: Position): Promise<void> {
        const block = this.bot.blockAt(new Vec3(position.x, position.y, position.z));
        if (!block || block.name === "air") {
            throw new Error(`No block to break at ${position.x}, ${position.y}, ${position.z}`);
        }
        
        const distance = this.bot.entity.position.distanceTo(block.position);
        if (distance > 4) {
            await this.moveTo(position);
        }

        if (!this.bot.canDigBlock(block)) {
            throw new Error(`Cannot dig block at ${position.x}, ${position.y}, ${position.z} (too far or obstructed)`);
        }
        
        await this.bot.dig(block);
    }

    private async placeBlock(position: Position, blockName: string): Promise<void> {
        const item = this.bot.inventory.items().find(i => i.name === blockName);
        if (!item) {
            throw new Error(`Do not have ${blockName} in inventory`);
        }
        await this.bot.equip(item, "hand");
        const refBlock = this.bot.blockAt(new Vec3(position.x, position.y - 1, position.z));
        if (!refBlock || refBlock.name === "air") {
            throw new Error(`No reference block below to place ${blockName} on at ${position.x}, ${position.y}, ${position.z}`);
        }
        const distance = this.bot.entity.position.distanceTo(refBlock.position);
        if (distance > 4) {
            await this.moveTo(position);
        }

        if (this.bot.entity.position.distanceTo(refBlock.position) > 5) {
            throw new Error(`Target position is too far to place block`);
        }

        await this.bot.placeBlock(refBlock, new Vec3(0, 1, 0));
    }

    private async equipItem(itemName: string): Promise<void> {
        const item = this.bot.inventory.items().find(i => i.name === itemName);
        if (!item) {
            throw new Error(`Do not have ${itemName} in inventory`);
        }
        await this.bot.equip(item, "hand");
    }

    private async craftItem(itemName: string, count: number = 1): Promise<void> {
        const recipe = this.bot.recipesFor(this.bot.registry.itemsByName[itemName]?.id, null, count, null)[0];
        if (!recipe) {
            throw new Error(`No recipe found or missing ingredients for ${itemName}`);
        }
        await this.bot.craft(recipe, count, undefined as any);
    }
}
