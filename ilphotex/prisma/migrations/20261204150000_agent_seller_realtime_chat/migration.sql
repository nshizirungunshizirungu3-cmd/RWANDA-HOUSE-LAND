CREATE TYPE "SupportVoiceCallStatus" AS ENUM (
  'RINGING',
  'ACTIVE',
  'REJECTED',
  'ENDED',
  'MISSED'
);

CREATE TYPE "SupportVoiceCallSignalKind" AS ENUM (
  'OFFER',
  'ANSWER',
  'ICE_CANDIDATE'
);

ALTER TABLE "SupportAttachment"
ADD COLUMN "messageId" TEXT;

CREATE INDEX "SupportAttachment_messageId_idx"
ON "SupportAttachment"("messageId");

ALTER TABLE "SupportAttachment"
ADD CONSTRAINT "SupportAttachment_messageId_fkey"
FOREIGN KEY ("messageId") REFERENCES "SupportMessage"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SupportPresence" (
  "id" TEXT NOT NULL,
  "threadId" TEXT NOT NULL,
  "participantKey" TEXT NOT NULL,
  "isTyping" BOOLEAN NOT NULL DEFAULT false,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SupportPresence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SupportPresence_threadId_participantKey_key"
ON "SupportPresence"("threadId", "participantKey");

CREATE INDEX "SupportPresence_threadId_lastSeenAt_idx"
ON "SupportPresence"("threadId", "lastSeenAt");

ALTER TABLE "SupportPresence"
ADD CONSTRAINT "SupportPresence_threadId_fkey"
FOREIGN KEY ("threadId") REFERENCES "SupportThread"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SupportVoiceCall" (
  "id" TEXT NOT NULL,
  "threadId" TEXT NOT NULL,
  "callerKey" TEXT NOT NULL,
  "calleeKey" TEXT NOT NULL,
  "status" "SupportVoiceCallStatus" NOT NULL DEFAULT 'RINGING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "endedAt" TIMESTAMP(3),
  CONSTRAINT "SupportVoiceCall_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SupportVoiceCall_threadId_status_createdAt_idx"
ON "SupportVoiceCall"("threadId", "status", "createdAt");

ALTER TABLE "SupportVoiceCall"
ADD CONSTRAINT "SupportVoiceCall_threadId_fkey"
FOREIGN KEY ("threadId") REFERENCES "SupportThread"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SupportVoiceCallSignal" (
  "id" TEXT NOT NULL,
  "callId" TEXT NOT NULL,
  "senderKey" TEXT NOT NULL,
  "kind" "SupportVoiceCallSignalKind" NOT NULL,
  "payload" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportVoiceCallSignal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SupportVoiceCallSignal_callId_createdAt_idx"
ON "SupportVoiceCallSignal"("callId", "createdAt");

ALTER TABLE "SupportVoiceCallSignal"
ADD CONSTRAINT "SupportVoiceCallSignal_callId_fkey"
FOREIGN KEY ("callId") REFERENCES "SupportVoiceCall"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
