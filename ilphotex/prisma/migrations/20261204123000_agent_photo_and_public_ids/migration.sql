CREATE SEQUENCE ils_system_public_id_seq START WITH 1;
CREATE SEQUENCE ils_agent_public_id_seq START WITH 1;

CREATE FUNCTION generate_system_public_id() RETURNS TEXT AS $$
DECLARE
    sequence_value BIGINT;
BEGIN
    sequence_value := nextval('ils_system_public_id_seq');
    RETURN 'SEP' || CASE
        WHEN sequence_value < 1000000000 THEN lpad(sequence_value::TEXT, 9, '0')
        ELSE sequence_value::TEXT
    END;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION generate_agent_public_id() RETURNS TEXT AS $$
DECLARE
    sequence_value BIGINT;
BEGIN
    sequence_value := nextval('ils_agent_public_id_seq');
    RETURN 'NPS' || CASE
        WHEN sequence_value < 100000 THEN lpad(sequence_value::TEXT, 5, '0')
        ELSE sequence_value::TEXT
    END;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE "Agent"
ADD COLUMN "publicId" TEXT,
ADD COLUMN "profilePhotoBytes" BYTEA,
ADD COLUMN "profilePhotoMimeType" TEXT;

UPDATE "Agent"
SET "publicId" = generate_agent_public_id();

ALTER TABLE "Agent"
ALTER COLUMN "publicId" SET DEFAULT generate_agent_public_id(),
ALTER COLUMN "publicId" SET NOT NULL;

CREATE UNIQUE INDEX "Agent_publicId_key" ON "Agent"("publicId");

DO $$
DECLARE
    table_name TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'AdminUser',
        'AgentSession',
        'MarketplaceUser',
        'Listing',
        'AgentProfileChangeRequest',
        'SellerAgentAssignment',
        'KycRecord',
        'CustomerInquiry',
        'AgentFollowUp',
        'PropertyTransaction',
        'Payment',
        'AgentCommission',
        'SupportThread',
        'AdminAuditEvent'
    ]
    LOOP
        EXECUTE format('ALTER TABLE %I ADD COLUMN "publicId" TEXT', table_name);
        EXECUTE format(
            'UPDATE %I SET "publicId" = generate_system_public_id()',
            table_name
        );
        EXECUTE format(
            'ALTER TABLE %I ALTER COLUMN "publicId" SET DEFAULT generate_system_public_id()',
            table_name
        );
        EXECUTE format(
            'ALTER TABLE %I ALTER COLUMN "publicId" SET NOT NULL',
            table_name
        );
        EXECUTE format(
            'CREATE UNIQUE INDEX %I ON %I("publicId")',
            table_name || '_publicId_key',
            table_name
        );
    END LOOP;
END;
$$;
