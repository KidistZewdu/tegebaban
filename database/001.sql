-- Fresh installs and upgrades are serialized by the caller in BEGIN IMMEDIATE.
CREATE TABLE users(
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 passwordHash TEXT, lang TEXT NOT NULL CHECK(lang IN ('am','en','ti','om')),
 demo INTEGER NOT NULL DEFAULT 0, synthetic INTEGER NOT NULL DEFAULT 0,
 createdAt TEXT NOT NULL, CHECK(demo OR synthetic OR passwordHash IS NOT NULL)
);
CREATE TABLE sessions(
 digest TEXT PRIMARY KEY, userId INTEGER NOT NULL REFERENCES users, expires INTEGER NOT NULL
);
CREATE INDEX sessions_expiration ON sessions(expires);
CREATE TABLE workspaces(id INTEGER PRIMARY KEY,ownerId INTEGER NOT NULL UNIQUE REFERENCES users);
CREATE TABLE workspace_members(
 workspaceId INTEGER NOT NULL REFERENCES workspaces,userId INTEGER NOT NULL REFERENCES users,
 PRIMARY KEY(workspaceId,userId)
);
CREATE TABLE roles(id TEXT PRIMARY KEY);
INSERT INTO roles VALUES('admin'),('manager'),('client'),('developer'),('analyst'),('qa'),('security'),('ai');
CREATE TABLE permissions(
 role TEXT NOT NULL REFERENCES roles, capability TEXT NOT NULL, PRIMARY KEY(role,capability)
);
INSERT INTO permissions VALUES
 ('admin','manage'),('manager','manage'),('admin','grant'),
 ('admin','decide'),('manager','decide'),('client','decide'),
 ('admin','editTests'),('manager','editTests'),('qa','editTests');
CREATE TABLE projects(
 id INTEGER PRIMARY KEY,workspaceId INTEGER NOT NULL REFERENCES workspaces,
 name TEXT NOT NULL,description TEXT NOT NULL,objectives TEXT NOT NULL,appType TEXT NOT NULL,
 ownerId INTEGER NOT NULL REFERENCES users
);
CREATE TABLE project_languages(
 projectId INTEGER NOT NULL REFERENCES projects,lang TEXT NOT NULL,PRIMARY KEY(projectId,lang)
);
CREATE TABLE project_members(
 projectId INTEGER NOT NULL REFERENCES projects,userId INTEGER NOT NULL REFERENCES users,
 role TEXT NOT NULL REFERENCES roles,PRIMARY KEY(projectId,userId)
);
CREATE INDEX by_member ON project_members(userId,projectId);
CREATE TABLE invitations(
 digest TEXT PRIMARY KEY,projectId INTEGER NOT NULL REFERENCES projects,role TEXT NOT NULL REFERENCES roles CHECK(role!='ai'),
 issuer INTEGER NOT NULL REFERENCES users,expires INTEGER NOT NULL,redeemedBy INTEGER REFERENCES users
);
CREATE TABLE simulation_models(id TEXT PRIMARY KEY);
INSERT INTO simulation_models VALUES('ticket'),('appointment'),('seat'),('order'),('course'),('file');
CREATE TABLE requirements(
 id INTEGER PRIMARY KEY,projectId INTEGER NOT NULL REFERENCES projects,domain TEXT NOT NULL REFERENCES simulation_models,
 version INTEGER NOT NULL DEFAULT 1,status TEXT NOT NULL CHECK(status IN ('collecting','revealed','pending','approved'))
);
CREATE INDEX project_requirements ON requirements(projectId);
CREATE TABLE requirement_versions(
 requirementId INTEGER NOT NULL REFERENCES requirements,version INTEGER NOT NULL,
 text TEXT NOT NULL,lang TEXT NOT NULL,structured TEXT NOT NULL CHECK(json_valid(structured)),
 authorId INTEGER NOT NULL REFERENCES users,at TEXT NOT NULL,mode TEXT NOT NULL CHECK(mode IN ('team','phone')),
 PRIMARY KEY(requirementId,version)
);
CREATE TABLE interpretations(
 id INTEGER PRIMARY KEY,requirementId INTEGER NOT NULL,version INTEGER NOT NULL,
 userId INTEGER REFERENCES users,name TEXT NOT NULL,role TEXT NOT NULL REFERENCES roles,
 text TEXT NOT NULL,lang TEXT NOT NULL,at TEXT NOT NULL,source TEXT NOT NULL CHECK(source IN ('human','demo','openai')),
 UNIQUE(requirementId,version,userId),
 FOREIGN KEY(requirementId,version) REFERENCES requirement_versions
);
CREATE TABLE business_rules(
 answerId INTEGER PRIMARY KEY REFERENCES interpretations,ruleId TEXT NOT NULL,
 representation TEXT NOT NULL CHECK(json_valid(representation)),uncertain INTEGER NOT NULL,
 confirmedBy INTEGER REFERENCES users
);
CREATE TABLE translations(
 id INTEGER PRIMARY KEY,requirementId INTEGER NOT NULL,version INTEGER NOT NULL,answerId INTEGER REFERENCES interpretations,
 lang TEXT NOT NULL,text TEXT NOT NULL,source TEXT NOT NULL CHECK(source IN ('demo','openai','reviewed')),
 reviewer INTEGER REFERENCES users, FOREIGN KEY(requirementId,version) REFERENCES requirement_versions
);
CREATE UNIQUE INDEX by_original ON translations(requirementId,version,ifnull(answerId,0),lang);
CREATE TABLE simulation_runs(
 id INTEGER PRIMARY KEY,requirementId INTEGER NOT NULL,version INTEGER NOT NULL,userId INTEGER NOT NULL REFERENCES users,
 rules TEXT NOT NULL CHECK(json_valid(rules)),at TEXT NOT NULL,FOREIGN KEY(requirementId,version) REFERENCES requirement_versions
);
CREATE INDEX runs_by_author ON simulation_runs(requirementId,version,userId,id);
CREATE TABLE simulation_events(
 runId INTEGER NOT NULL REFERENCES simulation_runs,step INTEGER NOT NULL,event TEXT NOT NULL,
 outcomes TEXT NOT NULL CHECK(json_valid(outcomes)),PRIMARY KEY(runId,step)
);
CREATE TABLE conflicts(
 requirementId INTEGER NOT NULL,version INTEGER NOT NULL,path TEXT CHECK(json_valid(path)),
 PRIMARY KEY(requirementId,version),FOREIGN KEY(requirementId,version) REFERENCES requirement_versions
);
CREATE TABLE analyses(
 id INTEGER PRIMARY KEY,requirementId INTEGER NOT NULL,version INTEGER NOT NULL,lang TEXT NOT NULL,
 details TEXT NOT NULL CHECK(json_valid(details)),at TEXT NOT NULL,
 FOREIGN KEY(requirementId,version) REFERENCES requirement_versions
);
CREATE INDEX requirement_analyses ON analyses(requirementId,version,id);
CREATE TABLE clarification_questions(id INTEGER PRIMARY KEY,analysisId INTEGER NOT NULL REFERENCES analyses,text TEXT NOT NULL);
CREATE TABLE comments(
 id INTEGER PRIMARY KEY,requirementId INTEGER NOT NULL,version INTEGER NOT NULL,
 userId INTEGER NOT NULL REFERENCES users,text TEXT NOT NULL,at TEXT NOT NULL,
 FOREIGN KEY(requirementId,version) REFERENCES requirement_versions
);
CREATE INDEX requirement_comments ON comments(requirementId,version);
CREATE TABLE decisions(
 id INTEGER PRIMARY KEY,requirementId INTEGER NOT NULL,version INTEGER NOT NULL,
 ruleId TEXT NOT NULL,text TEXT NOT NULL,userId INTEGER NOT NULL REFERENCES users,at TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','changes','review')),
 FOREIGN KEY(requirementId,version) REFERENCES requirement_versions
);
CREATE INDEX requirement_decisions ON decisions(requirementId,version);
CREATE UNIQUE INDEX current_decision ON decisions(requirementId,version) WHERE status IN ('pending','approved');
CREATE TABLE approvals(
 id INTEGER PRIMARY KEY,decisionId INTEGER NOT NULL REFERENCES decisions,userId INTEGER NOT NULL REFERENCES users,
 action TEXT NOT NULL CHECK(action IN ('approve','reject','changes')),reason TEXT NOT NULL,at TEXT NOT NULL,
 UNIQUE(decisionId,userId)
);
CREATE TABLE test_cases(
 id INTEGER PRIMARY KEY,decisionId INTEGER NOT NULL REFERENCES decisions,title TEXT NOT NULL,category TEXT NOT NULL,
 preconditions TEXT NOT NULL,events TEXT NOT NULL CHECK(json_valid(events)),steps TEXT NOT NULL,data TEXT NOT NULL,
 expected TEXT NOT NULL,priority TEXT NOT NULL,allowed INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','reviewed','review')),edited INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX decision_tests ON test_cases(decisionId);
CREATE TABLE reports(
 id INTEGER PRIMARY KEY,projectId INTEGER NOT NULL REFERENCES projects,requirementId INTEGER REFERENCES requirements,
 userId INTEGER NOT NULL REFERENCES users,kind TEXT NOT NULL,format TEXT NOT NULL,lang TEXT NOT NULL,at TEXT NOT NULL
);
CREATE TABLE audit_logs(
 id INTEGER PRIMARY KEY,projectId INTEGER NOT NULL REFERENCES projects,requirementId INTEGER REFERENCES requirements,
 userId INTEGER NOT NULL REFERENCES users,action TEXT NOT NULL,at TEXT NOT NULL
);
CREATE INDEX project_activity ON audit_logs(projectId,id);
CREATE TABLE notifications(
 userId INTEGER NOT NULL REFERENCES users,auditId INTEGER NOT NULL REFERENCES audit_logs,
 read INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(userId,auditId)
);
PRAGMA user_version = 1;
