CREATE TYPE "GoalEnrollmentStatus" AS ENUM (
    'ASSESSMENT_PENDING',
    'PLANNING',
    'ACTIVE',
    'MASTERED'
);

CREATE TABLE "goal_enrollments" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "target_role_id" TEXT NOT NULL,
    "status" "GoalEnrollmentStatus" NOT NULL DEFAULT 'ASSESSMENT_PENDING',
    "selected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "goal_enrollments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "goal_enrollments_user_id_target_role_id_key"
    ON "goal_enrollments"("user_id", "target_role_id");
CREATE INDEX "goal_enrollments_user_id_status_idx"
    ON "goal_enrollments"("user_id", "status");

ALTER TABLE "goal_enrollments"
    ADD CONSTRAINT "goal_enrollments_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "goal_enrollments"
    ADD CONSTRAINT "goal_enrollments_target_role_id_fkey"
    FOREIGN KEY ("target_role_id") REFERENCES "target_roles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
