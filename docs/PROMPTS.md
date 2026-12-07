# In-app AI prompts

Every AI feature in GlowBridge AI builds its prompt in `src/main.js` and sends it to Gemini through `server/index.js`.
This file summarises how each prompt is designed, for the design document's prompt log. Add your team's own
design and development prompts (the ones you typed into Claude, Gemini or AI Studio) to the team prompt log separately.

## Shared guardrail (added to every product-related prompt)

> Use ONLY the data provided. Never invent facts, certifications, claims, ingredient origin, trade eligibility or market prices.
> If a needed field is null, UNKNOWN, PENDING_VERIFICATION or NOT_COLLECTED, say it is missing and needs human verification.
> Cite source IDs (e.g. REF007) where you use them. Never claim regulatory approval. Use British spelling and plain text.

Why: the team's database brief requires the AI to flag gaps rather than fill them, and to avoid implying regulatory approval.

## Context injection

Product prompts include a generated `PRODUCT` block from the shared database: product fields, partial ingredient list with
concentrations and GB status, the marketing reference (proposed message, claims to avoid, evidence status) and the two
competitor benchmarks with source IDs. This grounds answers in the team's data instead of the model's general knowledge.

## Feature prompts

| Feature | Module | Prompt strategy | Output format |
| --- | --- | --- | --- |
| Weekly status report | Dashboard | Live task list + checklist; asks for RAG status, done, coming up, decisions needed (grouped), risks; forbids inventing tasks | Plain text, < 250 words |
| Meeting action extraction | Meeting recaps | Today's date given so "Wednesday"/"next week" become dates; strict JSON schema; "do not invent owners or dates" | JSON array (Gemini JSON mode) |
| Knowledge base Q&A | Knowledge | Retrieval by context stuffing: SOPs + brand profile + all product profiles; must name the source document; say so if not covered | Short answer + "Source:" |
| Onboarding plan | Knowledge (HR) | Role, product facts and document titles; day-by-day week 1, grouped week 2, check-ins | Plain text, < 320 words |
| Job description | Knowledge (HR) | Role + brand voice; fixed sections; inclusive language; "[to confirm]" instead of invented salary/benefits | Plain text, < 300 words |
| Compliance explanation | Ingredient checker | Receives the rule engine's result, rule scope and source scopes (REF008/REF009); explains what was and was not checked | Plain text, < 160 words |
| Label checker | Compliance & labels | GB label essentials checklist + claims to avoid + spelling; verdict, present, missing-with-fix | Structured plain text |
| Market research brief | Market & marketing | Product, competitors, market research rows; must list NOT_COLLECTED items as research gaps | Short headings, < 380 words |
| Marketing content | Market & marketing | Brand voice + proposed message; must avoid listed claims; ends with a claims check | Product page + caption |
| Claims screening | Market & marketing | User's copy judged sentence by sentence (OK / Review / Remove) against claims to avoid and evidence status; compliant rewrite | Structured plain text |
| Distributor, negotiation, supply-chain briefs | Market & marketing | Role-specific task instructions on top of the product context | Short headings |

## Evaluation approach

- Compliance decisions never come from the model: `src/lib/rules.js` decides, and `npm test` checks the three MG004 test cases.
- Each AI output is shown as a draft with a Copy button; the user reviews before using it.
- Prompts were refined when outputs drifted (for example, adding "plain text without markdown symbols", the JSON schema
  for meeting actions, and the instruction to report NOT_COLLECTED fields as gaps).
