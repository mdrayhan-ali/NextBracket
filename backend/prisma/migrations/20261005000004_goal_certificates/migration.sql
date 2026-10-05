ALTER TYPE "ExamType" ADD VALUE 'FINAL_GOAL';
ALTER TYPE "ActivityEventType" ADD VALUE 'GOAL_MASTERED';

CREATE TYPE "CertificateStatus" AS ENUM ('VALID', 'REVOKED');

ALTER TABLE "target_roles"
    ADD COLUMN "final_assessment_threshold_pct" INTEGER NOT NULL DEFAULT 90;

ALTER TABLE "certificates"
    ADD COLUMN "status" "CertificateStatus" NOT NULL DEFAULT 'VALID',
    ADD COLUMN "revoked_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "certificates_user_id_target_role_id_key"
    ON "certificates"("user_id", "target_role_id");
