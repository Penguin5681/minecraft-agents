import { AgentDecision } from "./llm";
import { WorldObservation } from "../agents/observation";
import { AgentAction } from "../minecraft/actions";

export function plan(
    decision: AgentDecision,
    observation: WorldObservation
): AgentAction[] {
    if (decision.plan && Array.isArray(decision.plan) && decision.plan.length > 0) {
        return decision.plan;
    }
    
    // Fallback if the LLM forgets to provide a plan
    return [ 
        {
            type: "wait",
            durationMs: 5000,
        },
    ];
}