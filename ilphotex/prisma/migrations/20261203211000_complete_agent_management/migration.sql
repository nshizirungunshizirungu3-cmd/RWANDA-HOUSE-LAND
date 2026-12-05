ALTER TABLE "Agent" ADD COLUMN "referralSource" TEXT;
ALTER TABLE "AgentCommission" ADD COLUMN "paymentNote" TEXT;

UPDATE "SystemSetting"
SET "value" = '0.2'
WHERE "key" = 'agent_commission_rate'
  AND "value" = ''
  AND EXISTS (
    SELECT 1
    FROM "SystemSetting"
    WHERE "key" = 'agent_commission_basis'
      AND "value" = ''
  );

UPDATE "SystemSetting"
SET "value" = 'sale_or_full_rent_contract'
WHERE "key" = 'agent_commission_basis'
  AND "value" = ''
  AND EXISTS (
    SELECT 1
    FROM "SystemSetting"
    WHERE "key" = 'agent_commission_rate'
      AND "value" = '0.2'
  );
