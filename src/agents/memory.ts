import { query } from "../database/postgres";
import { getEmbedding } from "../ai/llm";

export interface Memory {
    id: number;
    memoryType: string;
    content: string;
    importance: number;
    metadata: Record<string, unknown>;
    createdAt: Date;
}

export class MemoryManager {
    constructor(private readonly agentId: string) {}

    async remember(
        memoryType: string,
        content: string,
        importance = 0.5,
        metadata: Record<string, unknown> = {}
    ): Promise<void> {
        try {
            const embedding = await getEmbedding(content);
            await query(
                `
                INSERT INTO memories (
                    agent_id,
                    memory_type,
                    content,
                    importance,
                    metadata,
                    embedding
                )
                VALUES ($1, $2, $3, $4, $5, $6)
                `,
                [
                    this.agentId,
                    memoryType,
                    content,
                    importance,
                    metadata,
                    JSON.stringify(embedding)
                ]
            );
        } catch (e) {
            console.warn(`[Memory] Embedding failed, saving without vector. Error: ${(e as Error).message}`);
            await query(
                `
                INSERT INTO memories (
                    agent_id,
                    memory_type,
                    content,
                    importance,
                    metadata
                )
                VALUES ($1, $2, $3, $4, $5)
                `,
                [
                    this.agentId,
                    memoryType,
                    content,
                    importance,
                    metadata,
                ]
            );
        }
    }

    async recent(limit = 10): Promise<Memory[]> {
        return query<Memory>(
            `
            SELECT
                id,
                memory_type AS "memoryType",
                content,
                importance,
                metadata,
                created_at AS "createdAt"
            FROM memories
            WHERE agent_id = $1
            ORDER BY created_at DESC
            LIMIT $2
            `,
            [this.agentId, limit]
        );
    }

    async important(limit = 10): Promise<Memory[]> {
        return query<Memory>(
            `
            SELECT
                id,
                memory_type AS "memoryType",
                content,
                importance,
                metadata,
                created_at AS "createdAt"
            FROM memories
            WHERE agent_id = $1
            ORDER BY importance DESC, created_at DESC
            LIMIT $2
            `,
            [this.agentId, limit]
        );
    }

    async searchSemantic(queryText: string, limit = 5): Promise<Memory[]> {
        try {
            const embedding = await getEmbedding(queryText);
            return query<Memory>(
                `
                SELECT
                    id,
                    memory_type AS "memoryType",
                    content,
                    importance,
                    metadata,
                    created_at AS "createdAt"
                FROM memories
                WHERE agent_id = $1 AND embedding IS NOT NULL
                ORDER BY embedding <=> $2
                LIMIT $3
                `,
                [this.agentId, JSON.stringify(embedding), limit]
            );
        } catch (e) {
            console.warn(`[Memory] Semantic search failed: ${(e as Error).message}`);
            return [];
        }
    }
}