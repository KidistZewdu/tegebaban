-- Preset requirements keep their existing identifiers and have a null snapshot.
-- Rule and event indices in a user-defined model belong to one revision only.
INSERT INTO simulation_models(id) VALUES ('custom');
ALTER TABLE requirement_versions ADD COLUMN customModel TEXT
  CHECK (customModel IS NULL OR
    (json_valid(customModel) AND json_extract(customModel, '$.kind') IS 'custom'));

CREATE TRIGGER require_model_snapshot
BEFORE INSERT ON requirement_versions
WHEN (SELECT domain = 'custom' FROM requirements WHERE id = NEW.requirementId)
     != (NEW.customModel IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'Model snapshot does not match requirement domain');
END;

CREATE TRIGGER preserve_model_snapshot
BEFORE UPDATE OF customModel ON requirement_versions
WHEN NEW.customModel IS NOT OLD.customModel
BEGIN
  SELECT RAISE(ABORT, 'A changed model requires a new requirement version');
END;

PRAGMA user_version = 2;
