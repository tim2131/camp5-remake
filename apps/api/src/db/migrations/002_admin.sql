-- 管理者後台、操作紀錄、營主活動管理（2026 重製新增）

-- 平台管理者（跟會員、營主分開的帳號；每個沙盒複製一份示範管理者）
CREATE TABLE IF NOT EXISTS admin (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NULL,
  base_id INT NULL,
  name VARCHAR(30) NOT NULL,
  email VARCHAR(191) NOT NULL,
  password VARCHAR(100) NOT NULL,
  failed_login INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  valid TINYINT NOT NULL DEFAULT 1,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_admin_email (email),
  CONSTRAINT fk_admin_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 操作紀錄：會員下單、營主上架、管理者審核…都記在這裡
CREATE TABLE IF NOT EXISTS activity_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  role VARCHAR(10) NOT NULL COMMENT 'member／owner／admin',
  actor_id INT NULL,
  actor_name VARCHAR(50) NOT NULL DEFAULT '',
  action VARCHAR(30) NOT NULL COMMENT '例如 booking.create、camp.create、product.update',
  target VARCHAR(80) NOT NULL DEFAULT '',
  detail VARCHAR(255) NOT NULL DEFAULT '',
  ip VARCHAR(64) NOT NULL DEFAULT '',
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_log_sandbox_time (sandbox_id, created_time),
  CONSTRAINT fk_log_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 可領取的優惠代碼（會員在「優惠券」輸入代碼領取）；sandbox_id 為 NULL 的是全站共用
CREATE TABLE IF NOT EXISTS promo_code (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(50) NOT NULL,
  discount INT NOT NULL,
  min_spend INT NOT NULL DEFAULT 0,
  scope VARCHAR(10) NOT NULL DEFAULT '全站' COMMENT '訂營／商城／全站',
  days_valid INT NOT NULL DEFAULT 60,
  valid TINYINT NOT NULL DEFAULT 1,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_promo_code (code),
  CONSTRAINT fk_promo_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 管理者隱藏的評價（只影響這個沙盒；前台則數與平均分數會跟著重算）
CREATE TABLE IF NOT EXISTS review_hidden (
  sandbox_id CHAR(22) NOT NULL,
  kind VARCHAR(10) NOT NULL COMMENT 'camp／product',
  review_id INT NOT NULL,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (sandbox_id, kind, review_id),
  CONSTRAINT fk_hidden_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 商品、活動：管理者或營主在沙盒裡修改時，複製一份到沙盒（跟營地一樣），不影響其他訪客
ALTER TABLE product ADD COLUMN sandbox_id CHAR(22) NULL, ADD COLUMN base_pid INT NULL, ADD COLUMN created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE product ADD CONSTRAINT fk_product_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE;
ALTER TABLE add_act_intro ADD COLUMN sandbox_id CHAR(22) NULL, ADD COLUMN base_aid INT NULL;
ALTER TABLE add_act_intro ADD CONSTRAINT fk_act_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE;

-- 營地審核：退回原因；狀態 0 已下架、1 上架中、2 審核中、3 已退回、4 平台停權
ALTER TABLE camp ADD COLUMN review_note VARCHAR(200) NOT NULL DEFAULT '';
-- 客服訊息處理狀態
ALTER TABLE contact_message ADD COLUMN handled TINYINT NOT NULL DEFAULT 0;
