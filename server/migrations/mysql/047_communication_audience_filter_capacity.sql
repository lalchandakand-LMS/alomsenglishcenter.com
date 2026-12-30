-- Allow up to 100 validated student UIDs in a selected campaign audience.
ALTER TABLE communication_campaigns MODIFY audience_filter TEXT NOT NULL;
