import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { getPrisma } from "@/lib/prisma";

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 3;

function hashAnswer(id: string, answer: string): string {
  return createHash("sha256").update(`${id}:${answer}`).digest("hex");
}

export async function createHumanCheckChallenge(): Promise<{
  id: string;
  prompt: string;
}> {
  const prisma = getPrisma();
  const now = new Date();
  await prisma.humanCheckChallenge.deleteMany({
    where: { expiresAt: { lte: now } },
  });

  const left = randomInt(2, 10);
  const right = randomInt(2, 10);
  const id = randomBytes(24).toString("hex");
  const answer = String(left + right);

  await prisma.humanCheckChallenge.create({
    data: {
      id,
      answerHash: hashAnswer(id, answer),
      expiresAt: new Date(now.getTime() + CHALLENGE_TTL_MS),
    },
  });

  return { id, prompt: `${left} + ${right} = ?` };
}

export async function consumeHumanCheckChallenge(
  id: string,
  answer: string,
): Promise<boolean> {
  if (!/^[\da-f]{48}$/i.test(id) || !/^\d{1,2}$/.test(answer.trim())) {
    return false;
  }

  const prisma = getPrisma();
  const now = new Date();
  const challenge = await prisma.humanCheckChallenge.findUnique({
    where: { id },
  });

  if (
    !challenge ||
    challenge.expiresAt <= now ||
    challenge.attempts >= MAX_ATTEMPTS
  ) {
    return false;
  }

  const expected = Buffer.from(challenge.answerHash, "hex");
  const provided = Buffer.from(hashAnswer(id, answer.trim()), "hex");
  if (!timingSafeEqual(expected, provided)) {
    await prisma.humanCheckChallenge.updateMany({
      where: {
        id,
        expiresAt: { gt: now },
        attempts: { lt: MAX_ATTEMPTS },
      },
      data: { attempts: { increment: 1 } },
    });
    return false;
  }

  const consumed = await prisma.humanCheckChallenge.deleteMany({
    where: {
      id,
      expiresAt: { gt: now },
      attempts: { lt: MAX_ATTEMPTS },
      answerHash: challenge.answerHash,
    },
  });
  return consumed.count === 1;
}
