import { Pool, QueryResultRow } from "pg";
import { randomUUID } from "crypto";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured");
}

export const pool = new Pool({
    connectionString: databaseUrl,
    ssl: {
        rejectUnauthorized: false,
    },
});

export async function query<T extends QueryResultRow = any>(
    text: string,
    params: unknown[] = []
): Promise<T[]> {
    const result = await pool.query<T>(text, params);
    return result.rows;
}

export async function initializeDatabase(): Promise<void> {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS agents (
            id UUID PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            personality JSONB NOT NULL DEFAULT '{}',
            long_term_goal TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS memories (
            id BIGSERIAL PRIMARY KEY,
            agent_id UUID NOT NULL REFERENCES agents(id)
                ON DELETE CASCADE,

            memory_type TEXT NOT NULL,
            content TEXT NOT NULL,

            importance REAL NOT NULL DEFAULT 0.5,

            metadata JSONB NOT NULL DEFAULT '{}',

            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_memories_agent
            ON memories(agent_id);

        CREATE INDEX IF NOT EXISTS idx_memories_importance
            ON memories(agent_id, importance DESC);

        CREATE TABLE IF NOT EXISTS agent_goals (
            id BIGSERIAL PRIMARY KEY,
            agent_id UUID NOT NULL REFERENCES agents(id)
                ON DELETE CASCADE,

            goal TEXT NOT NULL,
            reasoning TEXT,

            status TEXT NOT NULL DEFAULT 'active',

            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            completed_at TIMESTAMPTZ
        );
    `);

    await pool.query(`
        ALTER TABLE agents
        ADD COLUMN IF NOT EXISTS long_term_goal TEXT;
    `);

    console.log("[Database] Initialized");
}

export async function getOrCreateAgent(
    name: string,
    personality: Record<string, any>
): Promise<string> {
    const existing = await query<{ id: string }>(
        `
        SELECT id
        FROM agents
        WHERE name = $1
        `,
        [name]
    );

    if (existing.length > 0) {
        return existing[0].id;
    }

    const id = randomUUID();

    await query(
        `
        INSERT INTO agents (
            id,
            name,
            personality
        )
        VALUES ($1, $2, $3)
        `,
        [id, name, personality]
    );

    return id;
}

export async function recordGoal(
    agentId: string,
    goal: string,
    reasoning: string
): Promise<string> {
    const rows = await query<{ id: string }>(
        `
        INSERT INTO agent_goals (
            agent_id,
            goal,
            reasoning
        )
        VALUES ($1, $2, $3)
        RETURNING id
        `,
        [agentId, goal, reasoning]
    );

    return rows[0].id;
}

export async function updateGoalStatus(
    goalId: string,
    status: string
): Promise<void> {
    await query(
        `
        UPDATE agent_goals
        SET status = $1,
            completed_at = CASE WHEN $1 IN ('completed', 'failed') THEN NOW() ELSE completed_at END
        WHERE id = $2
        `,
        [status, goalId]
    );
}