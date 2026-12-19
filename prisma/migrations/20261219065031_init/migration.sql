-- CreateEnum
CREATE TYPE "JlptLevel" AS ENUM ('N5', 'N4', 'N3', 'N2', 'N1');

-- CreateEnum
CREATE TYPE "LearningPhase" AS ENUM ('SWEEP_N5_N4', 'SWEEP_N3', 'SPRINT_N2', 'JAPAN_WORK_PREP', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "VocabDomain" AS ENUM ('JLPT_CORE', 'IT_SOFTWARE', 'JAPAN_LIFE', 'USER_CUSTOM');

-- CreateEnum
CREATE TYPE "FsrsState" AS ENUM ('NEW', 'LEARNING', 'REVIEW', 'RELEARNING');

-- CreateEnum
CREATE TYPE "ReviewRating" AS ENUM ('AGAIN', 'HARD', 'GOOD', 'EASY');

-- CreateEnum
CREATE TYPE "QuizType" AS ENUM ('KANJI_TO_MEANING', 'MEANING_TO_WORD', 'AUDIO_RECALL', 'CLOZE_CONTEXT');

-- CreateEnum
CREATE TYPE "DeliveryType" AS ENUM ('DAILY_VOCAB', 'DAILY_SWEEP', 'DAILY_REVIEW', 'DAILY_KAIWA', 'WEEKLY_DIGEST');

-- CreateEnum
CREATE TYPE "TransportStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "LearningStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "KaiwaTrack" AS ENUM ('DAILY_LIFE', 'IT_ENGINEERING', 'OFFICE_KEIGO', 'FREE_TOPIC');

-- CreateEnum
CREATE TYPE "KaiwaMode" AS ENUM ('VOICE_FIRST', 'TEXT_FREE', 'GUIDED_CHOICES', 'SHADOWING');

-- CreateEnum
CREATE TYPE "KaiwaSessionStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "TurnRole" AS ENUM ('BOT', 'USER');

-- CreateEnum
CREATE TYPE "TurnInputType" AS ENUM ('TEXT', 'VOICE', 'OPTION_CLICK');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "telegram_id" BIGINT NOT NULL,
    "username" TEXT,
    "display_name" TEXT,
    "current_jlpt" "JlptLevel" NOT NULL DEFAULT 'N5',
    "target_jlpt" "JlptLevel" NOT NULL DEFAULT 'N2',
    "learning_phase" "LearningPhase" NOT NULL DEFAULT 'SWEEP_N5_N4',
    "exam_date" DATE,
    "work_start_date" DATE,
    "profession" TEXT NOT NULL DEFAULT 'IT_SOFTWARE',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "daily_vocab_time" TEXT NOT NULL DEFAULT '08:00',
    "daily_kaiwa_time" TEXT NOT NULL DEFAULT '20:00',
    "daily_new_limit" INTEGER NOT NULL DEFAULT 10,
    "daily_sweep_limit" INTEGER NOT NULL DEFAULT 20,
    "daily_review_cap" INTEGER NOT NULL DEFAULT 15,
    "show_romaji" BOOLEAN NOT NULL DEFAULT false,
    "hide_kaiwa_text_first" BOOLEAN NOT NULL DEFAULT false,
    "preferred_kaiwa_track" "KaiwaTrack" NOT NULL DEFAULT 'IT_ENGINEERING',
    "daily_ai_quota" INTEGER NOT NULL DEFAULT 30,
    "is_admin" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kanji" (
    "id" UUID NOT NULL,
    "character" TEXT NOT NULL,
    "han_viet" TEXT NOT NULL,
    "meaning_vi" TEXT NOT NULL,
    "onyomi" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "kunyomi" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "radicals" TEXT,
    "mnemonic_vi" TEXT,
    "stroke_count" INTEGER,
    "jlpt_level" "JlptLevel" NOT NULL,
    "frequency_rank" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kanji_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vocabulary" (
    "id" UUID NOT NULL,
    "scope_key" TEXT NOT NULL DEFAULT 'GLOBAL',
    "word" TEXT NOT NULL,
    "reading" TEXT NOT NULL,
    "romaji" TEXT,
    "han_viet" TEXT,
    "meaning_vi" TEXT NOT NULL,
    "word_type" TEXT,
    "jlpt_level" "JlptLevel" NOT NULL,
    "domain" "VocabDomain" NOT NULL DEFAULT 'JLPT_CORE',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "register_note" TEXT,
    "example_jp" TEXT,
    "example_reading" TEXT,
    "example_vi" TEXT,
    "nuance_note" TEXT,
    "audio_file_id" TEXT,
    "example_audio_file_id" TEXT,
    "frequency_rank" INTEGER,
    "source" TEXT,
    "owner_user_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vocabulary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vocabulary_kanji" (
    "vocabulary_id" UUID NOT NULL,
    "kanji_id" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "vocabulary_kanji_pkey" PRIMARY KEY ("vocabulary_id","kanji_id")
);

-- CreateTable
CREATE TABLE "user_vocabulary" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "vocabulary_id" UUID NOT NULL,
    "fsrs_state" "FsrsState" NOT NULL DEFAULT 'NEW',
    "due_at" TIMESTAMP(3),
    "stability" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "difficulty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "elapsed_days" INTEGER NOT NULL DEFAULT 0,
    "scheduled_days" INTEGER NOT NULL DEFAULT 0,
    "learning_steps" INTEGER NOT NULL DEFAULT 0,
    "reps" INTEGER NOT NULL DEFAULT 0,
    "lapses" INTEGER NOT NULL DEFAULT 0,
    "last_review_at" TIMESTAMP(3),
    "is_mastered_by_sweep" BOOLEAN NOT NULL DEFAULT false,
    "is_suspended" BOOLEAN NOT NULL DEFAULT false,
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_vocabulary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "user_vocabulary_id" UUID NOT NULL,
    "rating" "ReviewRating" NOT NULL,
    "quiz_type" "QuizType" NOT NULL DEFAULT 'KANJI_TO_MEANING',
    "state_before" "FsrsState" NOT NULL,
    "state_after" "FsrsState" NOT NULL,
    "stability_after" DOUBLE PRECISION NOT NULL,
    "difficulty_after" DOUBLE PRECISION NOT NULL,
    "scheduled_days" INTEGER NOT NULL,
    "response_time_ms" INTEGER,
    "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_deliveries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "delivery_type" "DeliveryType" NOT NULL,
    "delivery_date" DATE NOT NULL,
    "transport_status" "TransportStatus" NOT NULL DEFAULT 'PENDING',
    "learning_status" "LearningStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "telegram_chat_id" BIGINT,
    "telegram_message_id" INTEGER,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "metadata" JSONB,
    "sent_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_delivery_items" (
    "id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "vocabulary_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "outcome" TEXT,

    CONSTRAINT "daily_delivery_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kaiwa_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "delivery_id" UUID,
    "track" "KaiwaTrack" NOT NULL DEFAULT 'IT_ENGINEERING',
    "mode" "KaiwaMode" NOT NULL DEFAULT 'VOICE_FIRST',
    "jlpt_level" "JlptLevel" NOT NULL,
    "scenario_code" TEXT,
    "scenario_title" TEXT NOT NULL,
    "scenario_brief_vi" TEXT NOT NULL,
    "ai_role_desc" TEXT NOT NULL,
    "target_vocab_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "used_vocab_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "max_turns" INTEGER NOT NULL DEFAULT 4,
    "current_turn" INTEGER NOT NULL DEFAULT 0,
    "status" "KaiwaSessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "recap_json" JSONB,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "kaiwa_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kaiwa_turns" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "turn_number" INTEGER NOT NULL,
    "role" "TurnRole" NOT NULL,
    "input_type" "TurnInputType" NOT NULL DEFAULT 'TEXT',
    "content_jp" TEXT NOT NULL,
    "content_vi" TEXT,
    "audio_file_id" TEXT,
    "feedback_vi" TEXT,
    "natural_suggestion_jp" TEXT,
    "hints_json" JSONB,
    "tokens_used" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kaiwa_turns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "feature" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "audio_seconds" DOUBLE PRECISION,
    "estimated_cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usage_date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_usage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bot_sessions" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bot_sessions_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_telegram_id_key" ON "users"("telegram_id");

-- CreateIndex
CREATE UNIQUE INDEX "kanji_character_key" ON "kanji"("character");

-- CreateIndex
CREATE INDEX "kanji_jlpt_level_idx" ON "kanji"("jlpt_level");

-- CreateIndex
CREATE INDEX "vocabulary_jlpt_level_domain_is_active_frequency_rank_idx" ON "vocabulary"("jlpt_level", "domain", "is_active", "frequency_rank");

-- CreateIndex
CREATE INDEX "vocabulary_owner_user_id_idx" ON "vocabulary"("owner_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "vocabulary_scope_key_word_reading_key" ON "vocabulary"("scope_key", "word", "reading");

-- CreateIndex
CREATE INDEX "vocabulary_kanji_kanji_id_idx" ON "vocabulary_kanji"("kanji_id");

-- CreateIndex
CREATE INDEX "user_vocabulary_user_id_is_suspended_is_mastered_by_sweep_d_idx" ON "user_vocabulary"("user_id", "is_suspended", "is_mastered_by_sweep", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "user_vocabulary_user_id_vocabulary_id_key" ON "user_vocabulary"("user_id", "vocabulary_id");

-- CreateIndex
CREATE INDEX "review_logs_user_id_reviewed_at_idx" ON "review_logs"("user_id", "reviewed_at");

-- CreateIndex
CREATE INDEX "review_logs_user_vocabulary_id_reviewed_at_idx" ON "review_logs"("user_vocabulary_id", "reviewed_at");

-- CreateIndex
CREATE INDEX "daily_deliveries_delivery_date_transport_status_idx" ON "daily_deliveries"("delivery_date", "transport_status");

-- CreateIndex
CREATE INDEX "daily_deliveries_user_id_delivery_date_idx" ON "daily_deliveries"("user_id", "delivery_date");

-- CreateIndex
CREATE UNIQUE INDEX "daily_deliveries_user_id_delivery_type_delivery_date_key" ON "daily_deliveries"("user_id", "delivery_type", "delivery_date");

-- CreateIndex
CREATE UNIQUE INDEX "daily_delivery_items_delivery_id_position_key" ON "daily_delivery_items"("delivery_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "daily_delivery_items_delivery_id_vocabulary_id_key" ON "daily_delivery_items"("delivery_id", "vocabulary_id");

-- CreateIndex
CREATE UNIQUE INDEX "kaiwa_sessions_delivery_id_key" ON "kaiwa_sessions"("delivery_id");

-- CreateIndex
CREATE INDEX "kaiwa_sessions_user_id_status_started_at_idx" ON "kaiwa_sessions"("user_id", "status", "started_at");

-- CreateIndex
CREATE INDEX "kaiwa_turns_session_id_turn_number_idx" ON "kaiwa_turns"("session_id", "turn_number");

-- CreateIndex
CREATE INDEX "ai_usage_logs_user_id_usage_date_idx" ON "ai_usage_logs"("user_id", "usage_date");

-- CreateIndex
CREATE INDEX "ai_usage_logs_usage_date_feature_idx" ON "ai_usage_logs"("usage_date", "feature");

-- AddForeignKey
ALTER TABLE "vocabulary" ADD CONSTRAINT "vocabulary_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vocabulary_kanji" ADD CONSTRAINT "vocabulary_kanji_vocabulary_id_fkey" FOREIGN KEY ("vocabulary_id") REFERENCES "vocabulary"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vocabulary_kanji" ADD CONSTRAINT "vocabulary_kanji_kanji_id_fkey" FOREIGN KEY ("kanji_id") REFERENCES "kanji"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_vocabulary" ADD CONSTRAINT "user_vocabulary_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_vocabulary" ADD CONSTRAINT "user_vocabulary_vocabulary_id_fkey" FOREIGN KEY ("vocabulary_id") REFERENCES "vocabulary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_logs" ADD CONSTRAINT "review_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_logs" ADD CONSTRAINT "review_logs_user_vocabulary_id_fkey" FOREIGN KEY ("user_vocabulary_id") REFERENCES "user_vocabulary"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_deliveries" ADD CONSTRAINT "daily_deliveries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_delivery_items" ADD CONSTRAINT "daily_delivery_items_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "daily_deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_delivery_items" ADD CONSTRAINT "daily_delivery_items_vocabulary_id_fkey" FOREIGN KEY ("vocabulary_id") REFERENCES "vocabulary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kaiwa_sessions" ADD CONSTRAINT "kaiwa_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kaiwa_sessions" ADD CONSTRAINT "kaiwa_sessions_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "daily_deliveries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kaiwa_turns" ADD CONSTRAINT "kaiwa_turns_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "kaiwa_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage_logs" ADD CONSTRAINT "ai_usage_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
