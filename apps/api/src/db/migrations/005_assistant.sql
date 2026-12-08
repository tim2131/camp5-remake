-- 營家小幫手（AI 助手）：每個示範環境每天可以問幾題（免費額度有限，避免被灌爆）；示範環境刪除時一起刪掉
CREATE TABLE assistant_usage (
  sandbox_id CHAR(22) NOT NULL,
  day DATE NOT NULL,
  n INT NOT NULL DEFAULT 0,
  PRIMARY KEY (sandbox_id, day),
  CONSTRAINT fk_assist_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
