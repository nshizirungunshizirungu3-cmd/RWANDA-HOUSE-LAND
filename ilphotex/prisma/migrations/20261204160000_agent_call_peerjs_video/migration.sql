CREATE TYPE "SupportCallMediaMode" AS ENUM ('AUDIO', 'VIDEO');

ALTER TABLE "SupportPresence"
ADD COLUMN "peerId" TEXT;

ALTER TABLE "SupportVoiceCall"
ADD COLUMN "mediaMode" "SupportCallMediaMode" NOT NULL DEFAULT 'AUDIO';
