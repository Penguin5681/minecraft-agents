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
    | { type: "attack_entity"; entityName: string; waitForCooldown?: boolean; chargeTicks?: number }
    | { type: "shoot_projectile"; targetEntityName?: string; targetPosition?: Position; chargeMs?: number }
    // bow / crossbow / trident / snowball / egg / ender pearl / fishing-rod cast & hook,
    // using whatever is currently equipped. chargeMs is optional draw time for bow/crossbow.
    | { type: "block_with_shield"; durationMs?: number }

    // --- Block Interaction ---
    | { type: "break_block"; position: Position }
    | { type: "stop_breaking_block" }
    | { type: "place_block"; position: Position; blockName: string } // also covers planting a single seed
    | { type: "use_block"; position: Position }
    // right-click a block with the held item: doors, levers, buttons, till soil,
    // fill/empty bucket (incl. extinguishing fire), bonemeal, ignite TNT with
    // flint & steel, open a furnace/crafting-table UI, etc.
    | { type: "open_container"; position: Position }
    | { type: "close_container" }

    // --- Item & Equipment ---
    | { type: "equip_item"; itemName: string; destination?: "hand" | "off-hand" | "head" | "chest" | "legs" | "feet" }
    // defaults to "hand"; covers armor slots and off-hand in one action
    | { type: "unequip_item"; destination: "hand" | "off-hand" | "head" | "chest" | "legs" | "feet" }
    | { type: "move_item_slot"; fromIndex: number; toIndex: number; count?: number }
    | { type: "drop_item_slot"; slotIndex: number; count?: number }
    | { type: "drop_item"; itemName: string; count?: number }
    | { type: "drop_all"; itemName: string } // drop every copy of an item type from inventory
    | { type: "collect_dropped_items"; radius?: number } // pick up nearby item entities after mining/killing
    | { type: "eat"; itemName?: string } // general "consume" action — food, potions, milk, golden apples
    | { type: "use_item_in_air" } // use item without a specific target (fishing rod reeling, empty map, spyglass, horn)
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
    | { type: "control_vehicle"; direction: "forward" | "back" | "left" | "right" | "jump"; jumpPower?: number; pitch?: number } // steer while riding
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
    | { type: "build_structure"; structureType: "wall" | "floor" | "cube" | "pyramid"; anchor: Position; width: number; height: number; depth: number; blockName: string }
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
                await this.attackEntity(action.entityName, action.waitForCooldown);
                break;

            case "eat":
                await this.eat();
                break;

            case "use_item_in_air":
                this.bot.activateItem();
                break;

            case "break_block":
                await this.breakBlock(action.position);
                break;

            case "stop_breaking_block":
                this.bot.stopDigging();
                break;

            case "open_container":
                await this.openContainer(action.position);
                break;

            case "close_container":
                if (this.bot.currentWindow) {
                    this.bot.closeWindow(this.bot.currentWindow);
                }
                break;

            case "move_item_slot":
                await this.bot.moveSlotItem(action.fromIndex, action.toIndex);
                break;

            case "drop_item_slot":
                await this.dropItemSlot(action.slotIndex, action.count);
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

            case "follow_entity":
                await this.followEntity(action.entityName, action.distance);
                break;

            case "stop":
                this.bot.pathfinder.stop();
                this.bot.clearControlStates();
                break;

            case "use_block":
                await this.useBlock(action.position);
                break;

            case "interact_entity":
                await this.interactEntity(action.entityName);
                break;

            case "drop_item":
                await this.dropItem(action.itemName, action.count);
                break;

            case "pillar_up":
                await this.pillarUp(action.height);
                break;

            case "breed_animals":
                await this.breedAnimals(action.entityName, action.foodItem);
                break;

            case "trade_with_villager":
                await this.tradeWithVillager(action.villagerEntityName, action.tradeIndex, action.count);
                break;

            case "build_structure":
                await this.buildStructure(action.structureType, action.anchor, action.width, action.height, action.depth, action.blockName);
                break;

            case "explore":
                await this.explore(action.direction, action.distance);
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
        entityName: string,
        waitForCooldown: boolean = true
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

            // Wait for weapon cooldown if required
            if (waitForCooldown) {
                await new Promise((resolve) => setTimeout(resolve, 600));
            } else {
                await new Promise((resolve) => setTimeout(resolve, 100)); // spam
            }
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

    private async followEntity(entityName: string, distance: number = 2): Promise<void> {
        const entity = this.findNearestEntity(entityName);
        if (!entity) throw new Error(`Could not find entity to follow: ${entityName}`);
        
        console.log(`[Skill] Following ${entityName}`);
        this.bot.pathfinder.setGoal(new goals.GoalFollow(entity, distance), true);
    }

    private async useBlock(position: Position): Promise<void> {
        const block = this.bot.blockAt(new Vec3(position.x, position.y, position.z));
        if (!block) throw new Error("Block not found");
        
        if (this.bot.entity.position.distanceTo(block.position) > 4) {
            await this.moveTo(position);
        }
        await this.bot.activateBlock(block);
    }

    private async interactEntity(entityName: string): Promise<void> {
        const entity = this.findNearestEntity(entityName);
        if (!entity) throw new Error(`Could not find entity: ${entityName}`);
        
        if (this.bot.entity.position.distanceTo(entity.position) > 4) {
            try {
                await this.bot.pathfinder.goto(new goals.GoalNear(entity.position.x, entity.position.y, entity.position.z, 2));
            } catch (e) {}
        }
        await this.bot.activateEntity(entity);
    }

    private async dropItem(itemName: string, count?: number): Promise<void> {
        const itemType = this.bot.registry.itemsByName[itemName]?.id;
        if (!itemType) throw new Error(`Unknown item: ${itemName}`);
        await this.bot.toss(itemType, null, count ?? 1);
    }

    private async pillarUp(height: number): Promise<void> {
        console.log(`[Skill] Pillaring up ${height} blocks`);
        const blockItems = this.bot.inventory.items().filter(i => this.bot.registry.blocksByName[i.name]);
        if (blockItems.length === 0) throw new Error("No blocks in inventory to pillar up with");
        
        await this.bot.equip(blockItems[0], "hand");
        
        for (let i = 0; i < height; i++) {
            const refPos = this.bot.entity.position.offset(0, -1, 0);
            const refBlock = this.bot.blockAt(refPos);
            if (!refBlock) break;
            
            this.bot.setControlState("jump", true);
            await this.wait(300);
            try {
                await this.bot.placeBlock(refBlock, new Vec3(0, 1, 0));
            } catch (e) {
                this.bot.setControlState("jump", false);
                break;
            }
            this.bot.setControlState("jump", false);
            await this.wait(200);
        }
    }

    private async breedAnimals(entityName: string, foodItem?: string): Promise<void> {
        console.log(`[Skill] Breeding ${entityName} with ${foodItem}`);
        const entities = Object.values(this.bot.entities).filter(e => 
            (e.name === entityName || e.type === entityName) && 
            e.position && 
            this.bot.entity.position.distanceTo(e.position) < 16
        );
        
        if (entities.length < 2) throw new Error(`Not enough ${entityName}s nearby to breed (need at least 2)`);
        
        if (foodItem) {
            const food = this.bot.inventory.items().find(i => i.name === foodItem);
            if (!food) throw new Error(`Do not have ${foodItem}`);
            await this.bot.equip(food, "hand");
        }
        
        for (let i = 0; i < 2; i++) {
            const entity = entities[i];
            if (entity.position) {
                try {
                    await this.bot.pathfinder.goto(new goals.GoalNear(entity.position.x, entity.position.y, entity.position.z, 2));
                } catch(e) {}
            }
            await this.bot.activateEntity(entity);
            await this.wait(500);
        }
    }

    private async tradeWithVillager(entityName: string, tradeIndex: number, count: number = 1): Promise<void> {
        const entity = this.findNearestEntity(entityName);
        if (!entity || entity.name !== 'villager') throw new Error("Villager not found nearby");
        
        if (entity.position) {
            await this.bot.pathfinder.goto(new goals.GoalNear(entity.position.x, entity.position.y, entity.position.z, 2));
        }
        
        const villager = await this.bot.openVillager(entity);
        try {
            const trade = villager.trades[tradeIndex];
            if (!trade) throw new Error(`Trade index ${tradeIndex} not found`);
            if (trade.tradeDisabled) throw new Error("Trade is disabled by the villager");
            
            await this.bot.trade(villager, tradeIndex, count);
            console.log(`[Skill] Traded successfully!`);
        } finally {
            villager.close();
        }
    }

    private async explore(direction?: string, distance: number = 50): Promise<void> {
        let dx = 0;
        let dz = 0;
        
        if (direction === "north") dz = -distance;
        else if (direction === "south") dz = distance;
        else if (direction === "east") dx = distance;
        else if (direction === "west") dx = -distance;
        else {
            const angle = Math.random() * Math.PI * 2;
            dx = Math.cos(angle) * distance;
            dz = Math.sin(angle) * distance;
        }

        const goalX = this.bot.entity.position.x + dx;
        const goalZ = this.bot.entity.position.z + dz;
        
        console.log(`[Skill] Exploring ${direction ?? 'randomly'} towards ${Math.floor(goalX)}, ${Math.floor(goalZ)}`);
        await this.bot.pathfinder.goto(new goals.GoalXZ(Math.floor(goalX), Math.floor(goalZ)));
    }

    private async buildStructure(
        type: "wall" | "floor" | "cube" | "pyramid",
        anchor: Position,
        width: number,
        height: number,
        depth: number,
        blockName: string
    ): Promise<void> {
        console.log(`[Skill] Building a ${type} of ${blockName} at ${anchor.x}, ${anchor.y}, ${anchor.z}`);

        const itemType = this.bot.registry.itemsByName[blockName]?.id;
        if (!itemType) throw new Error(`Unknown block: ${blockName}`);

        const positionsToPlace: Vec3[] = [];

        // Generate the coordinates to place blocks based on the structure type
        if (type === "floor") {
            for (let x = 0; x < width; x++) {
                for (let z = 0; z < depth; z++) {
                    positionsToPlace.push(new Vec3(Math.floor(anchor.x + x), Math.floor(anchor.y), Math.floor(anchor.z + z)));
                }
            }
        } else if (type === "wall") {
            // Walls are either along the X axis or Z axis depending on the dimensions passed
            for (let x = 0; x < width; x++) {
                for (let y = 0; y < height; y++) {
                    for (let z = 0; z < depth; z++) {
                        positionsToPlace.push(new Vec3(Math.floor(anchor.x + x), Math.floor(anchor.y + y), Math.floor(anchor.z + z)));
                    }
                }
            }
        } else if (type === "cube") {
            // Hollow cube (a house shell)
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    for (let z = 0; z < depth; z++) {
                        // Only place blocks on the outer edges
                        if (x === 0 || x === width - 1 || z === 0 || z === depth - 1 || y === 0 || y === height - 1) {
                            positionsToPlace.push(new Vec3(Math.floor(anchor.x + x), Math.floor(anchor.y + y), Math.floor(anchor.z + z)));
                        }
                    }
                }
            }
        } else if (type === "pyramid") {
            // A basic pyramid roof
            let currentWidth = width;
            let currentDepth = depth;
            let startX = 0;
            let startZ = 0;
            
            for (let y = 0; y < height && currentWidth > 0 && currentDepth > 0; y++) {
                for (let x = 0; x < currentWidth; x++) {
                    for (let z = 0; z < currentDepth; z++) {
                        positionsToPlace.push(new Vec3(Math.floor(anchor.x + startX + x), Math.floor(anchor.y + y), Math.floor(anchor.z + startZ + z)));
                    }
                }
                startX++;
                startZ++;
                currentWidth -= 2;
                currentDepth -= 2;
            }
        }

        const requiredBlocks = positionsToPlace.length;
        const availableBlocks = this.bot.inventory.count(itemType, null);

        if (availableBlocks < requiredBlocks) {
            throw new Error(`Not enough ${blockName} to build this structure. Have ${availableBlocks}, need ${requiredBlocks}. Gather more first!`);
        }

        // Execute the building process layer by layer (Y-axis first)
        positionsToPlace.sort((a, b) => a.y - b.y);

        for (const pos of positionsToPlace) {
            const existingBlock = this.bot.blockAt(pos);
            // Skip if the block is already there
            if (existingBlock && existingBlock.name === blockName) continue;

            // Find a valid reference block to place against
            const refPos = pos.offset(0, -1, 0); // Usually place on the block below
            const refBlock = this.bot.blockAt(refPos);

            if (!refBlock || refBlock.name === "air" || refBlock.name === "water" || refBlock.name === "lava") {
                console.warn(`[Skill] Cannot place block at ${pos.x}, ${pos.y}, ${pos.z} - no valid reference block below it.`);
                continue; // Skip this block if there's nothing to attach it to yet
            }

            try {
                // Manually call the individual placeBlock wrapper which handles pathfinding and equipping
                await this.placeBlock(pos, blockName);
            } catch (e) {
                console.warn(`[Skill] Failed to place block at ${pos.x}, ${pos.y}, ${pos.z}: ${(e as Error).message}`);
            }
        }
        
        console.log(`[Skill] Finished building structure.`);
    }

    private async dropItemSlot(slotIndex: number, count?: number): Promise<void> {
        const item = this.bot.inventory.slots[slotIndex];
        if (!item) throw new Error("Slot is empty");
        await this.bot.toss(item.type, item.metadata, count || item.count);
    }

    private async openContainer(position: Position): Promise<void> {
        const block = this.bot.blockAt(new Vec3(position.x, position.y, position.z));
        if (!block) throw new Error("Block not found");
        if (this.bot.entity.position.distanceTo(block.position) > 4) {
            await this.moveTo(position);
        }
        await this.bot.openContainer(block);
    }
}
