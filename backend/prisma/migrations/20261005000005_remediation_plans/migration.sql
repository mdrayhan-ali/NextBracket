CREATE TYPE "RemediationPlanStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

CREATE TABLE "remediation_plans" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "topic_id" TEXT NOT NULL,
    "status" "RemediationPlanStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "remediation_plans_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "remediation_tasks" (
    "id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "resource_id" TEXT,
    "sequence_order" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "estimated_minutes" INTEGER NOT NULL,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "remediation_tasks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "remediation_plans_exam_id_key" ON "remediation_plans"("exam_id");
CREATE INDEX "remediation_plans_user_id_topic_id_created_at_idx" ON "remediation_plans"("user_id", "topic_id", "created_at");
CREATE UNIQUE INDEX "remediation_tasks_plan_id_sequence_order_key" ON "remediation_tasks"("plan_id", "sequence_order");

ALTER TABLE "remediation_plans"
    ADD CONSTRAINT "remediation_plans_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "remediation_plans_exam_id_fkey"
    FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "remediation_plans_topic_id_fkey"
    FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "remediation_tasks"
    ADD CONSTRAINT "remediation_tasks_plan_id_fkey"
    FOREIGN KEY ("plan_id") REFERENCES "remediation_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "remediation_tasks_resource_id_fkey"
    FOREIGN KEY ("resource_id") REFERENCES "learning_resources"("id") ON DELETE SET NULL ON UPDATE CASCADE;
