# Architectural Decision: Question Pool

## Context
The current Prisma schema requires `ExamQuestion` records to have a valid `examId` (a foreign key to the `Exam` table). This means questions cannot exist independently in the database without an active exam session.

## Decision
Instead of modifying the schema to support a separate question bank table, we are storing the pool of available questions in a JSON file (\`question-pool.json\`).

## Mechanism
When a new exam is started:
1. The backend reads questions from \`question-pool.json\`.
2. It filters/samples questions based on the exam's target topics.
3. It creates new \`ExamQuestion\` records in the database linked to the newly created \`examId\`.

This approach avoids schema migrations while fully supporting the diagnostic exam generation.
