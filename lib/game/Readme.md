diagrams related to the code for understanding 

# The game's journey (what the code models)

        ADVANCE (host starts)
 LOBBY ───────────────────────► QUESTION 1
                                    │
                                    │ CLOSE (host closes the question)
                                    ▼
                                 REVEAL 1 ◄──────────────┐
                                    │                    │
                                    │ ADVANCE            │
                                    ▼                    │
                         ┌── more questions left? ──┐    │
                         │                          │    │
                        yes                         no   │
                         │                          │    │
                         ▼                          ▼    │
                    QUESTION 2                    ENDED   │
                         │                                │
                         │ CLOSE                          │
                         └──────────► REVEAL 2 ───────────┘
                                      (same loop for every question)

 END (host leaves early): LOBBY / QUESTION / REVEAL ──────► ENDED

# What transition(state, event) does each time it's called

 transition(state, event)
          │
          ▼
   what is event.type?
          │
   ┌──────┼────────────────────┐
   │      │                    │
ADVANCE  CLOSE                END
   │      │                    │
   ▼      ▼                    ▼
 phase?  phase is             phase is
   │     'question'?          not 'ended'?
   │      │                    │
 ┌─┴──┐  yes → REVEAL         yes → ENDED
lobby reveal  no ↓              no ↓
 │     │                    
 │   next = index + 1
 │     │
 │   next >= count?
 │    yes → ENDED
 │    no  → QUESTION (next)
 ▼
QUESTION (index 0)

 Anything that doesn't match above falls out the bottom:
 ──► { ok: false, error: INVALID_TRANSITION }

# Where it sits in machine.ts

 machine.ts
 ├─ types you already pasted     GamePhase   GameState, GameEvent
 |
 └─ the new code (below them)                   TransitionError,TransitionResult,createGame(),  ok(), transition()