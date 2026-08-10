export interface Position {
    x: number;
    y: number;
    z: number;
}

export interface InventoryItem {
    name: string;
    count: number;
}

export interface NearbyEntity {
    name: string;
    distance: number;
    position: Position;
}

export interface NearbyPlayer {
    name: string;
    distance: number;
    position: Position;
}

export interface NearbyBlock {
    name: string;
    distance: number;
    position: Position;
}

export interface WorldObservation {
    timestamp: number;

    self: {
        position: Position;
        health: number;
        hunger: number;
        inventory: InventoryItem[];
        equipment: {
            hand: string | null;
        };
        isUnderAttack: boolean;
    };

    nearbyPlayers: NearbyPlayer[];
    nearbyEntities: NearbyEntity[];
    nearbyBlocks: NearbyBlock[];

    world: {
        timeOfDay: number;
        dimension: string;
    };
}
