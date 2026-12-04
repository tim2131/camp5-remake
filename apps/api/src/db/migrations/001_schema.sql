-- 森活營家 資料表
-- 沿用 mfee22 原本的表名與欄位名（例如 camp.Cid、camp_county.Yid、product.Pid、camp_order.orderstatus_id），
-- 只補上必要的欄位、外鍵與索引；調整內容整理在 docs/CHANGES.md。
-- 相容 MySQL 8 / MariaDB 10.6+ / TiDB。

-- ---------------------------------------------------------------- 訪客沙盒（新增）
-- 每位訪客一個沙盒：會員、營主、訂單、收藏、點數都掛在沙盒底下，24 小時後連同資料一起刪除
CREATE TABLE IF NOT EXISTS sandbox (
  id CHAR(22) NOT NULL PRIMARY KEY,
  ip VARCHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sandbox_seen (last_seen_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- 分類（原本的表）
CREATE TABLE IF NOT EXISTS camp_region (
  id INT NOT NULL PRIMARY KEY,
  camp_region VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS camp_county (
  Yid INT NOT NULL PRIMARY KEY,
  campregion_id INT NOT NULL,
  camp_county VARCHAR(20) NOT NULL,
  CONSTRAINT fk_county_region FOREIGN KEY (campregion_id) REFERENCES camp_region (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 營地環境（草皮、森林…）
CREATE TABLE IF NOT EXISTS camp_cate1 (
  id INT NOT NULL PRIMARY KEY,
  camp_item VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 帳篷類型
CREATE TABLE IF NOT EXISTS tent_cate1 (
  id INT NOT NULL PRIMARY KEY,
  tent_item VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_status (
  id INT NOT NULL PRIMARY KEY,
  status VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_cate_big (
  id INT NOT NULL PRIMARY KEY,
  name VARCHAR(20) NOT NULL,
  valid TINYINT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- 營主（原本的表＋沙盒欄位）
CREATE TABLE IF NOT EXISTS camp_owner (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NULL,
  base_id INT NULL COMMENT '沙盒裡的示範營主對應的原始營主 id（用來判斷擁有哪些營地）',
  company_name VARCHAR(100) NOT NULL,
  name VARCHAR(50) NOT NULL DEFAULT '' COMMENT '聯絡人',
  email VARCHAR(191) NOT NULL,
  password VARCHAR(100) NOT NULL,
  address VARCHAR(250) NOT NULL DEFAULT '',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  tax_id VARCHAR(20) NOT NULL DEFAULT '',
  bank VARCHAR(100) NOT NULL DEFAULT '',
  failed_login INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  valid TINYINT NOT NULL DEFAULT 1,
  UNIQUE KEY uq_owner_email (sandbox_id, email),
  CONSTRAINT fk_owner_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- 營地
CREATE TABLE IF NOT EXISTS camp (
  Cid INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NULL COMMENT 'NULL＝所有人看到的營地；有值＝某位訪客的營主新增或修改的營地',
  base_cid INT NULL COMMENT '沙盒裡複製出來的營地，對應原始營地 Cid',
  campowner_id INT NULL,
  campcate1_id INT NOT NULL,
  campregion_id INT NOT NULL,
  campcounty_id INT NOT NULL,
  camp_name VARCHAR(100) NOT NULL,
  camp_tag TINYINT NOT NULL DEFAULT 0 COMMENT '0 無、1 促銷、2 主打',
  camp_price INT NOT NULL DEFAULT 0,
  camp_price_old INT NOT NULL DEFAULT 0,
  camp_add VARCHAR(250) NOT NULL DEFAULT '',
  camp_long VARCHAR(30) NOT NULL DEFAULT '',
  camp_lat VARCHAR(30) NOT NULL DEFAULT '',
  map_x DECIMAL(4,3) NOT NULL DEFAULT 0.5 COMMENT '示意地圖上的位置（0～1）',
  map_y DECIMAL(4,3) NOT NULL DEFAULT 0.5,
  camp_note TEXT NULL,
  camp_intro TEXT NULL,
  camp_intro2 TEXT NULL,
  altitude INT NOT NULL DEFAULT 0,
  pet TINYINT NOT NULL DEFAULT 0,
  theme VARCHAR(20) NOT NULL DEFAULT '',
  fav_base INT NOT NULL DEFAULT 0 COMMENT '示範用的收藏人數基數',
  rate_base_count INT NOT NULL DEFAULT 0 COMMENT '示範用的評價數基數',
  rate_base_avg DECIMAL(2,1) NOT NULL DEFAULT 0,
  valid TINYINT NOT NULL DEFAULT 1 COMMENT '0 已下架、1 上架中、2 審核中',
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_camp_list (sandbox_id, valid),
  KEY idx_camp_base (sandbox_id, base_cid),
  CONSTRAINT fk_camp_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE,
  CONSTRAINT fk_camp_cate FOREIGN KEY (campcate1_id) REFERENCES camp_cate1 (id),
  CONSTRAINT fk_camp_region FOREIGN KEY (campregion_id) REFERENCES camp_region (id),
  CONSTRAINT fk_camp_county FOREIGN KEY (campcounty_id) REFERENCES camp_county (Yid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS camp_pic (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  camp_id INT NOT NULL,
  img1 VARCHAR(250) NOT NULL DEFAULT '',
  img2 VARCHAR(250) NOT NULL DEFAULT '',
  img3 VARCHAR(250) NOT NULL DEFAULT '',
  img4 VARCHAR(250) NOT NULL DEFAULT '',
  img5 VARCHAR(250) NOT NULL DEFAULT '',
  img6 VARCHAR(250) NOT NULL DEFAULT '',
  img7 VARCHAR(250) NOT NULL DEFAULT '',
  img8 VARCHAR(250) NOT NULL DEFAULT '',
  valid TINYINT NOT NULL DEFAULT 1,
  UNIQUE KEY uq_camp_pic (camp_id),
  CONSTRAINT fk_pic_camp FOREIGN KEY (camp_id) REFERENCES camp (Cid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS camp_facility (
  camp_id INT NOT NULL PRIMARY KEY,
  food VARCHAR(100) NOT NULL DEFAULT '',
  car VARCHAR(100) NOT NULL DEFAULT '',
  ac VARCHAR(100) NOT NULL DEFAULT '',
  wifi VARCHAR(100) NOT NULL DEFAULT '',
  tel VARCHAR(100) NOT NULL DEFAULT '',
  people VARCHAR(100) NOT NULL DEFAULT '',
  CONSTRAINT fk_facility_camp FOREIGN KEY (camp_id) REFERENCES camp (Cid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tent (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  camp_id INT NOT NULL,
  tentcate_id INT NOT NULL,
  name VARCHAR(50) NOT NULL,
  price INT NOT NULL COMMENT '假日價',
  price_weekday INT NOT NULL DEFAULT 0 COMMENT '平日價',
  quantity INT NOT NULL DEFAULT 1 COMMENT '每晚可訂帳數',
  number VARCHAR(20) NOT NULL DEFAULT '' COMMENT '可住人數',
  tentcreated_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  img VARCHAR(250) NOT NULL DEFAULT '',
  intro VARCHAR(500) NOT NULL DEFAULT '',
  valid TINYINT NOT NULL DEFAULT 1,
  KEY idx_tent_camp (camp_id),
  CONSTRAINT fk_tent_camp FOREIGN KEY (camp_id) REFERENCES camp (Cid) ON DELETE CASCADE,
  CONSTRAINT fk_tent_cate FOREIGN KEY (tentcate_id) REFERENCES tent_cate1 (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 加購活動
CREATE TABLE IF NOT EXISTS add_act_intro (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  price INT NOT NULL DEFAULT 0,
  intro VARCHAR(500) NOT NULL DEFAULT '',
  name VARCHAR(50) NOT NULL,
  pic VARCHAR(250) NOT NULL DEFAULT '',
  unit VARCHAR(10) NOT NULL DEFAULT '人',
  when_text VARCHAR(50) NOT NULL DEFAULT '',
  camp_id INT NULL COMMENT '舉辦營地（NULL＝全台合作營地）',
  pts_text VARCHAR(50) NOT NULL DEFAULT '',
  eco TINYINT NOT NULL DEFAULT 0,
  valid TINYINT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- 會員（原本的 user 表）
CREATE TABLE IF NOT EXISTS user (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NULL,
  user_name VARCHAR(191) NOT NULL COMMENT '登入用的 email',
  gender VARCHAR(10) NOT NULL DEFAULT '',
  password VARCHAR(100) NOT NULL,
  code VARCHAR(100) NULL COMMENT '忘記密碼的重設碼（雜湊後存放）',
  code_expires DATETIME NULL,
  name VARCHAR(50) NOT NULL,
  bday DATE NULL,
  phone VARCHAR(30) NOT NULL DEFAULT '',
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  address VARCHAR(250) NOT NULL DEFAULT '',
  acc_total INT NOT NULL DEFAULT 0 COMMENT '累積消費',
  point INT NOT NULL DEFAULT 0 COMMENT '目前點數（異動明細在 point_log）',
  level VARCHAR(20) NOT NULL DEFAULT '新森友',
  provider VARCHAR(20) NOT NULL DEFAULT '' COMMENT '第三方登入：google / facebook',
  failed_login INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  valid TINYINT NOT NULL DEFAULT 1,
  UNIQUE KEY uq_user_email (sandbox_id, user_name),
  CONSTRAINT fk_user_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 點數明細（新增：原本只有 user.point 一個數字，看不到怎麼來的）
CREATE TABLE IF NOT EXISTS point_log (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  points INT NOT NULL,
  note VARCHAR(100) NOT NULL,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_point_user (user_id, created_time),
  CONSTRAINT fk_point_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupon (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(50) NOT NULL DEFAULT '',
  discount INT NOT NULL,
  min_spend INT NOT NULL DEFAULT 0,
  scope VARCHAR(10) NOT NULL DEFAULT '全站' COMMENT '商城／訂營／全站',
  promo_code VARCHAR(30) NOT NULL,
  pastdue_date DATE NOT NULL,
  status TINYINT NOT NULL DEFAULT 1 COMMENT '1 可使用、0 已使用',
  UNIQUE KEY uq_coupon (user_id, promo_code),
  CONSTRAINT fk_coupon_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS camp_fav (
  camp_id INT NOT NULL,
  user_id INT NOT NULL,
  valid TINYINT NOT NULL DEFAULT 1,
  PRIMARY KEY (camp_id, user_id),
  CONSTRAINT fk_cfav_camp FOREIGN KEY (camp_id) REFERENCES camp (Cid) ON DELETE CASCADE,
  CONSTRAINT fk_cfav_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- 訂位
CREATE TABLE IF NOT EXISTS camp_order (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NULL,
  order_no VARCHAR(20) NOT NULL,
  user_id INT NULL COMMENT 'NULL＝示範用的其他旅客',
  camp_id INT NOT NULL,
  orderstatus_id INT NOT NULL,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  orderdate_start DATE NOT NULL,
  orderdate_end DATE NOT NULL,
  number_people INT NOT NULL DEFAULT 1,
  coupon VARCHAR(30) NOT NULL DEFAULT '',
  discount INT NOT NULL DEFAULT 0,
  total INT NOT NULL,
  pay_method VARCHAR(20) NOT NULL DEFAULT '',
  contact_name VARCHAR(50) NOT NULL DEFAULT '',
  contact_phone VARCHAR(30) NOT NULL DEFAULT '',
  contact_email VARCHAR(191) NOT NULL DEFAULT '',
  note VARCHAR(500) NOT NULL DEFAULT '',
  recycle_status VARCHAR(10) NOT NULL DEFAULT '' COMMENT '空白、pending 待審核、approved 已核發、rejected 已退回',
  recycle_items VARCHAR(500) NOT NULL DEFAULT '',
  recycle_points INT NOT NULL DEFAULT 0,
  recycle_note VARCHAR(200) NOT NULL DEFAULT '',
  UNIQUE KEY uq_corder_no (sandbox_id, order_no),
  KEY idx_corder_user (user_id),
  KEY idx_corder_camp (camp_id, orderdate_start),
  CONSTRAINT fk_corder_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE,
  CONSTRAINT fk_corder_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE,
  CONSTRAINT fk_corder_camp FOREIGN KEY (camp_id) REFERENCES camp (Cid) ON DELETE CASCADE,
  CONSTRAINT fk_corder_status FOREIGN KEY (orderstatus_id) REFERENCES order_status (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS camp_orderdet (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tent_id INT NOT NULL,
  camp_id INT NOT NULL,
  camporder_id INT NOT NULL,
  tent_qty INT NOT NULL,
  price INT NOT NULL DEFAULT 0 COMMENT '下單當時的小計',
  KEY idx_det_tent (tent_id),
  CONSTRAINT fk_det_order FOREIGN KEY (camporder_id) REFERENCES camp_order (id) ON DELETE CASCADE,
  CONSTRAINT fk_det_tent FOREIGN KEY (tent_id) REFERENCES tent (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 加購活動明細（原本另有 add_act_order 表但沒有跟訂位關聯，改成直接掛在訂位上）
CREATE TABLE IF NOT EXISTS add_act_orderdet (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  activity_order_id INT NOT NULL COMMENT 'camp_order.id',
  activity_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  number_people INT NOT NULL DEFAULT 1,
  price INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_actdet_order FOREIGN KEY (activity_order_id) REFERENCES camp_order (id) ON DELETE CASCADE,
  CONSTRAINT fk_actdet_act FOREIGN KEY (activity_id) REFERENCES add_act_intro (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS camp_rate (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  camp_id INT NOT NULL,
  user_id INT NULL,
  order_id INT NULL,
  reviewer_name VARCHAR(20) NOT NULL DEFAULT '',
  camp_comment VARCHAR(500) NOT NULL,
  camp_stars TINYINT NOT NULL,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  valid TINYINT NOT NULL DEFAULT 1,
  KEY idx_crate_camp (camp_id, created_time),
  CONSTRAINT fk_crate_camp FOREIGN KEY (camp_id) REFERENCES camp (Cid) ON DELETE CASCADE,
  CONSTRAINT fk_crate_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- 商品
CREATE TABLE IF NOT EXISTS product (
  Pid INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  product_name VARCHAR(100) NOT NULL,
  product_tag TINYINT NOT NULL DEFAULT 0 COMMENT '0 無、1 促銷、2 主打',
  product_price INT NOT NULL,
  product_price_old INT NOT NULL DEFAULT 0,
  product_point INT NOT NULL DEFAULT 0 COMMENT '可用多少點兌換',
  product_intro TEXT NULL,
  product_feats TEXT NULL COMMENT 'JSON 陣列：商品特色',
  product_spec TEXT NULL COMMENT 'JSON 物件：尺寸規格',
  product_stock INT NOT NULL DEFAULT 0,
  fav_base INT NOT NULL DEFAULT 0,
  rate_base_count INT NOT NULL DEFAULT 0,
  rate_base_avg DECIMAL(2,1) NOT NULL DEFAULT 0,
  valid TINYINT NOT NULL DEFAULT 1,
  CONSTRAINT fk_product_cate FOREIGN KEY (category_id) REFERENCES product_cate_big (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_color (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  color VARCHAR(20) NOT NULL,
  hex VARCHAR(10) NOT NULL DEFAULT '',
  img VARCHAR(250) NOT NULL DEFAULT '',
  sort INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_color_product FOREIGN KEY (product_id) REFERENCES product (Pid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_size (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  size VARCHAR(20) NOT NULL,
  sort INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_size_product FOREIGN KEY (product_id) REFERENCES product (Pid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_fav (
  product_id INT NOT NULL,
  user_id INT NOT NULL,
  valid TINYINT NOT NULL DEFAULT 1,
  PRIMARY KEY (product_id, user_id),
  CONSTRAINT fk_pfav_product FOREIGN KEY (product_id) REFERENCES product (Pid) ON DELETE CASCADE,
  CONSTRAINT fk_pfav_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 購物車（新增：原本存在瀏覽器 localStorage，換裝置就不見；改成存在會員底下）
CREATE TABLE IF NOT EXISTS cart (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '',
  size VARCHAR(20) NOT NULL DEFAULT '',
  quantity INT NOT NULL DEFAULT 1,
  redeem TINYINT NOT NULL DEFAULT 0 COMMENT '1＝用點數兌換',
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cart_item (user_id, product_id, color, size),
  CONSTRAINT fk_cart_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_product FOREIGN KEY (product_id) REFERENCES product (Pid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_order (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_no VARCHAR(20) NOT NULL,
  orderstatus_id INT NOT NULL,
  user_id INT NOT NULL,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fare INT NOT NULL DEFAULT 0,
  total INT NOT NULL,
  coupon VARCHAR(30) NOT NULL DEFAULT '',
  discount INT NOT NULL DEFAULT 0,
  points_used INT NOT NULL DEFAULT 0,
  ship_method VARCHAR(20) NOT NULL DEFAULT '',
  pay_method VARCHAR(20) NOT NULL DEFAULT '',
  receiver VARCHAR(50) NOT NULL DEFAULT '',
  receiver_phone VARCHAR(30) NOT NULL DEFAULT '',
  receiver_address VARCHAR(250) NOT NULL DEFAULT '',
  delivery_time DATE NULL,
  UNIQUE KEY uq_porder_no (user_id, order_no),
  CONSTRAINT fk_porder_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE,
  CONSTRAINT fk_porder_status FOREIGN KEY (orderstatus_id) REFERENCES order_status (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_orderdet (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  product_orderid INT NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '',
  size VARCHAR(20) NOT NULL DEFAULT '',
  quantity INT NOT NULL,
  price INT NOT NULL DEFAULT 0 COMMENT '下單當時的單價（兌換為 0）',
  redeem_points INT NOT NULL DEFAULT 0,
  valid TINYINT NOT NULL DEFAULT 1,
  CONSTRAINT fk_pdet_order FOREIGN KEY (product_orderid) REFERENCES product_order (id) ON DELETE CASCADE,
  CONSTRAINT fk_pdet_product FOREIGN KEY (product_id) REFERENCES product (Pid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_rate (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  user_id INT NULL,
  order_id INT NULL,
  reviewer_name VARCHAR(20) NOT NULL DEFAULT '',
  product_comment VARCHAR(500) NOT NULL,
  product_stars TINYINT NOT NULL,
  comment_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  valid TINYINT NOT NULL DEFAULT 1,
  KEY idx_prate_product (product_id, comment_time),
  CONSTRAINT fk_prate_product FOREIGN KEY (product_id) REFERENCES product (Pid) ON DELETE CASCADE,
  CONSTRAINT fk_prate_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- 其他（新增）
-- 營主上傳的營地照片：免費主機的硬碟重開就清空，所以照片存在資料庫，跟著沙盒一起清除
CREATE TABLE IF NOT EXISTS upload (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  owner_id INT NOT NULL,
  mime VARCHAR(30) NOT NULL,
  data MEDIUMBLOB NOT NULL,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_upload_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_message (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  type VARCHAR(20) NOT NULL,
  name VARCHAR(50) NOT NULL,
  email VARCHAR(191) NOT NULL,
  message VARCHAR(2000) NOT NULL,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_contact_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
