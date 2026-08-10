import { Bot } from "mineflayer";
import { goals } from "mineflayer-pathfinder";
import { Vec3 } from "vec3";

export interface Position {
    x: number;
    y: number;
    z: number;
}

// ============================================================================
// AgentAction — merged action schema for the autonomous Minecraft agent
//
// `Position` is assumed to be defined elsewhere in your codebase,
// e.g. `type Position = { x: number; y: number; z: number }`.
//
// This is a merge of two prior drafts of this schema. Where the drafts
// disagreed on granularity, the more general/composable action was kept
// and the narrower duplicate(s) were folded into it (noted inline).
// Where the drafts disagreed on naming, the clearer name was kept.
// Pure client/UI actions (open/close inventory or container screens,
// toggle_perspective, swap_hands) were dropped — they don't change
// agent or world state and are implied by the macro actions below.
// See the consolidation notes at the bottom of the file for the full list.
// ============================================================================

export type AgentAction =
    // ============================================================
    // MICRO ACTIONS — Primitive Movements & Interactions
    // ============================================================

    // --- Movement ---
    | { type: "move_to"; position: Position }
    | { type: "move_to_entity"; entityName: string }
    | { type: "follow_entity"; entityName: string; distance?: number } // continuous follow; works for any entity, not just players
    | { type: "flee_from_entity"; entityName: string; distance?: number } // run from a threat
    | { type: "stop" } // cancel current pathfinding/movement goal
    | { type: "jump" }
    | { type: "set_sneak"; sneaking: boolean } // avoid fall damage, sneak past mobs, edge-safe building
    | { type: "set_sprint"; sprinting: boolean }
    | { type: "swim" } // explicit swim control (usually automatic)
    | { type: "fly"; flying: boolean } // toggle creative/elytra flight
    | { type: "look_at"; position: Position }
    | { type: "look_at_entity"; entityName: string } // track a moving target (e.g. while talking)
    | { type: "turn"; yaw: number; pitch: number } // relative rotation, for fine aiming beyond look_at

    // --- Combat ---
    | { type: "attack_entity"; entityName: string }
    | { type: "shoot_projectile"; targetEntityName?: string; targetPosition?: Position; chargeMs?: number }
    // bow / crossbow / trident / snowball / egg / ender pearl / fishing-rod cast & hook,
    // using whatever is currently equipped. chargeMs is optional draw time for bow/crossbow.
    | { type: "block_with_shield"; durationMs?: number }

    // --- Block Interaction ---
    | { type: "break_block"; position: Position }
    | { type: "place_block"; position: Position; blockName: string } // also covers planting a single seed
    | { type: "use_block"; position: Position }
    // right-click a block with the held item: doors, levers, buttons, till soil,
    // fill/empty bucket (incl. extinguishing fire), bonemeal, ignite TNT with
    // flint & steel, open a furnace/crafting-table UI, etc.

    // --- Item & Equipment ---
    | { type: "equip_item"; itemName: string; destination?: "hand" | "off-hand" | "head" | "chest" | "legs" | "feet" }
    // defaults to "hand"; covers armor slots and off-hand in one action
    | { type: "unequip_item"; destination: "hand" | "off-hand" | "head" | "chest" | "legs" | "feet" }
    | { type: "drop_item"; itemName: string; count?: number }
    | { type: "drop_all"; itemName: string } // drop every copy of an item type from inventory
    | { type: "collect_dropped_items"; radius?: number } // pick up nearby item entities after mining/killing
    | { type: "eat"; itemName?: string } // general "consume" action — food, potions, milk, golden apples
    | { type: "interact_entity"; entityName: string }
    // generic right-click on an entity: trade, shear, milk, tame, breed, feed,
    // leash, mount — behavior follows whatever's equipped
    | { type: "dismount" }
    | { type: "use_firework"; durationMs: number } // boost elytra flight

    // --- Communication ---
    | { type: "chat"; message: string }
    | { type: "whisper"; playerName: string; message: string }
    | { type: "run_command"; command: string } // execute a server command (/tp, /give, etc.) — OP only

    // --- Vehicles & Mounts ---
    | { type: "control_vehicle"; direction: "forward" | "back" | "left" | "right" | "jump" } // steer while riding
    | { type: "place_vehicle"; vehicleName: string; position: Position } // place a boat/minecart
    | { type: "teleport"; position: Position } // instant, no pathfinding — OP/creative only

    // --- Misc ---
    | { type: "wait"; durationMs: number }
    | { type: "respawn" } // click through the death screen; otherwise the agent can get stuck after dying

    // ============================================================
    // MACRO ACTIONS — High-Level Skills
    // ============================================================

    // --- Resource & Inventory ---
    | { type: "gather_resource"; resourceName: string; count: number }
    | { type: "craft_item"; itemName: string; count?: number }
    | { type: "smelt_items"; itemName: string; fuelName: string; count: number; furnacePosition: Position }
    | { type: "brew_potion"; ingredients: string[]; waterBottles: number; brewingStandPos: Position }
    | { type: "enchant_item"; itemName: string; enchantment: string; level?: number; tablePos: Position }
    | { type: "repair_item"; itemName: string; material: string; anvilPos: Position }
    | { type: "name_entity"; entityName: string; newName: string; nameTagPos: Position }
    | { type: "store_items"; chestPosition: Position; items: { name: string; count: number }[] }
    | { type: "retrieve_items"; chestPosition: Position; items: { name: string; count: number }[] }
    | { type: "deposit_all"; chestPosition: Position; except?: string[] } // dump whole inventory into a container
    | { type: "withdraw_all"; chestPosition: Position } // take everything out of a container
    | { type: "discard_items"; items: { name: string; count: number }[] } // free inventory space, no chest nearby

    // --- Building ---
    | { type: "build_blueprint"; blueprintName: string; origin: Position }
    | { type: "pillar_up"; height: number } // jump + place block underneath, repeated
    | { type: "fill_area"; from: Position; to: Position; blockName: string } // replace all blocks in a volume
    | { type: "clone_area"; from: Position; to: Position; destination: Position }

    // --- Farming & Animals ---
    | { type: "till_and_plant"; area: { min: Position; max: Position }; seedName: string }
    // for a single crop, use place_block with the seed as blockName instead
    | { type: "harvest_crops"; area: { min: Position; max: Position } }
    // for a single crop, use break_block instead
    | { type: "breed_animals"; entityName: string; foodItem?: string; count?: number }

    // --- Navigation ---
    | { type: "explore"; direction?: "north" | "south" | "east" | "west"; distance?: number; biome?: string }
    // undirected scouting by default, or — if biome is set — travel toward the nearest matching biome
    | { type: "scan_area"; radius: number } // perceive surroundings without moving
    | { type: "set_home"; position: Position; name?: string } // agent's own named waypoint/base marker
    | { type: "return_to_base"; name?: string }

    // --- Combat / Survival ---
    | { type: "hunt_mob"; mobName: string; count: number }
    | { type: "flee_to_safety" } // emergency retreat/shelter (low HP, night mobs, drowning, lava-adjacent)

    // --- Social / Economy ---
    | { type: "trade_with_villager"; villagerEntityName: string; tradeIndex: number; count?: number }

    // --- Sleep ---
    | { type: "sleep"; bedPosition: Position };

// ============================================================================
// Consolidation notes (what was folded in, and where):
//
// - interact_block, use_item_on_block          → use_block
// - open_door, close_door, activate_redstone,
//   ignite_tnt, extinguish_fire                → use_block
// - mount_entity, shear_sheep, milk_cow,
//   tame_wolf                                  → interact_entity
// - drink_potion, heal                         → eat
// - equip_armor, offhand_item, equip_elytra    → equip_item (destination field)
// - swap_hands                                 → equip_item (re-equip to swap)
// - pickup_nearby_items                        → collect_dropped_items (renamed)
// - follow_player                              → follow_entity (generalized)
// - explore_biome                              → explore (biome field added)
// - plant_crop, harvest_crop (single-position)  → place_block / break_block,
//   with till_and_plant / harvest_crops for area work
// - use_item (ambiguous "right-click air")     → replaced by explicit
//   eat / shoot_projectile / block_with_shield
// - exit_boat                                  → dismount
// - sneak/sprint/fly boolean field naming      → renamed to sneaking/
//   sprinting/flying to avoid field name == type name
// - dropped entirely: open_inventory, close_inventory, open_container,
//   close_container, toggle_perspective (no effect on agent/world state)
// ============================================================================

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

            case "smelt_items":
                await this.smeltItems(action.itemName, action.fuelName, action.count, action.furnacePosition);
                break;

            case "sleep":
                await this.sleep(action.bedPosition);
                break;

            case "gather_resource":
                await this.gatherResource(action.resourceName, action.count);
                break;

            case "store_items":
                await this.storeItems(action.chestPosition, action.items);
                break;

            case "retrieve_items":
                await this.retrieveItems(action.chestPosition, action.items);
                break;

            case "deposit_all":
                await this.depositAll(action.chestPosition, action.except);
                break;

            case "withdraw_all":
                await this.withdrawAll(action.chestPosition);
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
        console.log(`[Skill] Crafting ${count} of ${itemName}`);
        const itemType = this.bot.registry.itemsByName[itemName]?.id;
        if (!itemType) throw new Error(`Unknown item: ${itemName}`);

        const recipes = this.bot.recipesFor(itemType, null, count, null);
        if (recipes.length === 0) {
            throw new Error(`No recipe found or missing ingredients for ${itemName}`);
        }
        const recipe = recipes[0];

        let craftingTableBlock = null;
        if (recipe.requiresTable) {
            const tableId = this.bot.registry.blocksByName["crafting_table"].id;
            craftingTableBlock = this.bot.findBlock({ matching: tableId, maxDistance: 32 });
            
            if (!craftingTableBlock) {
                const hasTable = this.bot.inventory.items().find(i => i.name === 'crafting_table');
                if (hasTable) {
                    throw new Error(`Requires a crafting table. You have one in your inventory, but you need to use 'place_block' to place it first.`);
                } else {
                    throw new Error(`Requires a crafting table, but none is nearby. Craft or find one first.`);
                }
            }

            await this.moveTo(craftingTableBlock.position);
        }

        await this.bot.craft(recipe, count, craftingTableBlock ?? undefined);
        console.log(`[Skill] Successfully crafted ${itemName}`);
    }

    private async smeltItems(itemName: string, fuelName: string, count: number, furnacePosition?: Position): Promise<void> {
        console.log(`[Skill] Smelting ${count} of ${itemName} using ${fuelName}`);
        
        let furnaceBlock = null;
        if (furnacePosition) {
            furnaceBlock = this.bot.blockAt(new Vec3(furnacePosition.x, furnacePosition.y, furnacePosition.z));
        } else {
            const furnaceId = this.bot.registry.blocksByName["furnace"].id;
            furnaceBlock = this.bot.findBlock({ matching: furnaceId, maxDistance: 32 });
        }

        if (!furnaceBlock || furnaceBlock.name !== "furnace") {
            throw new Error("Could not find a furnace. Place one first.");
        }

        await this.moveTo(furnaceBlock.position);

        const furnace = await this.bot.openFurnace(furnaceBlock);
        
        const itemType = this.bot.registry.itemsByName[itemName]?.id;
        const fuelType = this.bot.registry.itemsByName[fuelName]?.id;
        
        if (!itemType || !fuelType) {
            furnace.close();
            throw new Error("Unknown item or fuel type.");
        }

        try {
            await furnace.putFuel(fuelType, null, count);
            await furnace.putInput(itemType, null, count);
            
            await new Promise<void>((resolve, reject) => {
                let smeltedCount = 0;
                const onUpdate = () => {
                    const outputItem = furnace.outputItem();
                    if (outputItem && outputItem.count >= count) {
                        furnace.removeListener('update', onUpdate);
                        resolve();
                    }
                };
                furnace.on('update', onUpdate);
                setTimeout(() => {
                    furnace.removeListener('update', onUpdate);
                    reject(new Error("Smelting timed out."));
                }, count * 15000);
            });

            await furnace.takeOutput();
        } finally {
            furnace.close();
        }
        console.log(`[Skill] Successfully smelted ${itemName}`);
    }

    private async sleep(bedPosition?: Position): Promise<void> {
        let bedBlock = null;
        if (bedPosition) {
            bedBlock = this.bot.blockAt(new Vec3(bedPosition.x, bedPosition.y, bedPosition.z));
        } else {
            bedBlock = this.bot.findBlock({ 
                matching: block => this.bot.isABed(block), 
                maxDistance: 32 
            });
        }

        if (!bedBlock || !this.bot.isABed(bedBlock)) {
            throw new Error("Could not find a bed.");
        }

        await this.moveTo(bedBlock.position);
        await this.bot.sleep(bedBlock);
        
        // Wait until morning
        await new Promise<void>((resolve) => {
            const onWake = () => {
                this.bot.removeListener('wake', onWake);
                resolve();
            };
            this.bot.on('wake', onWake);
        });
    }

    private async gatherResource(resourceName: string, targetCount: number): Promise<void> {
        console.log(`[Skill] Starting to gather ${targetCount} of ${resourceName}`);
        
        const itemType = this.bot.registry.itemsByName[resourceName]?.id;
        if (itemType === undefined) throw new Error(`Unknown item: ${resourceName}`);

        let currentCount = this.bot.inventory.count(itemType, null);

        let attempts = 0;
        while (currentCount < targetCount && attempts < 10) {
            attempts++;
            
            // 1. Find the nearest block of this type
            const blocks = this.bot.findBlocks({
                matching: (b) => b.name === resourceName,
                maxDistance: 64,
                count: 1
            });

            if (blocks.length === 0) {
                throw new Error(`Could not find any ${resourceName} nearby to gather.`);
            }

            const targetPos = blocks[0];
            const block = this.bot.blockAt(targetPos);

            // 2. Move to it and break it
            if (block) {
                try {
                    await this.moveTo(targetPos);
                    if (this.bot.canDigBlock(block)) {
                        await this.bot.dig(block);
                    } else {
                        console.warn(`[Skill] Could not dig block at ${targetPos}`);
                    }
                } catch (err) {
                    console.warn(`[Skill] Error while gathering:`, (err as Error).message);
                }
            }

            // 3. Wait a moment for the item entity to drop, then move to it to pick it up
            await new Promise((resolve) => setTimeout(resolve, 1500));
            
            // Find the dropped item entity (mineflayer represents dropped items as entities where entity.name or type is 'item')
            const droppedItem = Object.values(this.bot.entities).find(e => 
                e.type === 'object' && // in modern mineflayer/minecraft, dropped items are often 'object' type
                e.position &&
                e.position.distanceTo(targetPos) < 4
            );

            if (droppedItem && droppedItem.position) {
                try {
                    await this.moveTo(droppedItem.position);
                    await new Promise(r => setTimeout(r, 500)); // wait for pickup
                } catch (e) {
                    // Ignore pickup movement errors
                }
            }

            // 4. Update count
            currentCount = this.bot.inventory.count(itemType, null);
            console.log(`[Skill] Gathered ${currentCount}/${targetCount} ${resourceName}`);
        }

        if (currentCount < targetCount) {
            throw new Error(`Failed to gather enough ${resourceName}. Got ${currentCount}/${targetCount}.`);
        }
    }

    private async openChestAt(position: Position) {
        const chestBlock = this.bot.blockAt(new Vec3(position.x, position.y, position.z));
        if (!chestBlock || !chestBlock.name.includes("chest") && !chestBlock.name.includes("barrel")) {
            throw new Error(`No chest or barrel found at ${position.x}, ${position.y}, ${position.z}`);
        }

        if (this.bot.entity.position.distanceTo(chestBlock.position) > 4) {
            await this.moveTo(position);
        }

        return await this.bot.openChest(chestBlock);
    }

    private async storeItems(chestPosition: Position, items: { name: string; count: number }[]): Promise<void> {
        console.log(`[Skill] Storing items in chest at ${chestPosition.x}, ${chestPosition.y}, ${chestPosition.z}`);
        const chest = await this.openChestAt(chestPosition);

        try {
            for (const req of items) {
                const itemType = this.bot.registry.itemsByName[req.name]?.id;
                if (!itemType) {
                    console.warn(`[Skill] Unknown item: ${req.name}`);
                    continue;
                }
                
                const inventoryCount = this.bot.inventory.count(itemType, null);
                const amountToDeposit = Math.min(req.count, inventoryCount);

                if (amountToDeposit > 0) {
                    await chest.deposit(itemType, null, amountToDeposit);
                    console.log(`[Skill] Deposited ${amountToDeposit} ${req.name}`);
                } else {
                    console.warn(`[Skill] Do not have enough ${req.name} to deposit.`);
                }
            }
        } finally {
            chest.close();
        }
    }

    private async retrieveItems(chestPosition: Position, items: { name: string; count: number }[]): Promise<void> {
        console.log(`[Skill] Retrieving items from chest at ${chestPosition.x}, ${chestPosition.y}, ${chestPosition.z}`);
        const chest = await this.openChestAt(chestPosition);

        try {
            for (const req of items) {
                const itemType = this.bot.registry.itemsByName[req.name]?.id;
                if (!itemType) {
                    console.warn(`[Skill] Unknown item: ${req.name}`);
                    continue;
                }

                // Count items in chest
                const chestItemCount = chest.containerItems().filter(i => i.type === itemType).reduce((sum, item) => sum + item.count, 0);
                const amountToWithdraw = Math.min(req.count, chestItemCount);

                if (amountToWithdraw > 0) {
                    await chest.withdraw(itemType, null, amountToWithdraw);
                    console.log(`[Skill] Withdrew ${amountToWithdraw} ${req.name}`);
                } else {
                    console.warn(`[Skill] Chest does not have enough ${req.name}.`);
                }
            }
        } finally {
            chest.close();
        }
    }

    private async depositAll(chestPosition: Position, except?: string[]): Promise<void> {
        console.log(`[Skill] Depositing all items to chest at ${chestPosition.x}, ${chestPosition.y}, ${chestPosition.z}`);
        const chest = await this.openChestAt(chestPosition);

        try {
            const exceptions = new Set(except || []);
            const itemsToDeposit = this.bot.inventory.items().filter(item => !exceptions.has(item.name));

            for (const item of itemsToDeposit) {
                await chest.deposit(item.type, item.metadata, item.count);
                console.log(`[Skill] Deposited ${item.count} ${item.name}`);
            }
        } finally {
            chest.close();
        }
    }

    private async withdrawAll(chestPosition: Position): Promise<void> {
        console.log(`[Skill] Withdrawing all items from chest at ${chestPosition.x}, ${chestPosition.y}, ${chestPosition.z}`);
        const chest = await this.openChestAt(chestPosition);

        try {
            const itemsToWithdraw = chest.containerItems();

            for (const item of itemsToWithdraw) {
                await chest.withdraw(item.type, item.metadata, item.count);
                console.log(`[Skill] Withdrew ${item.count} ${item.name}`);
            }
        } finally {
            chest.close();
        }
    }
}
