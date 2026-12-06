-- 綠界金流（測試環境）的交易紀錄：一筆訂單每次按「前往付款」都會產生一筆（綠界的交易編號不能重複使用）
-- 示範環境刪除時一起刪掉
CREATE TABLE pay_txn (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  kind VARCHAR(10) NOT NULL COMMENT 'booking＝訂位、order＝商品訂單',
  order_no VARCHAR(20) NOT NULL,
  trade_no VARCHAR(20) NOT NULL COMMENT '送給綠界的 MerchantTradeNo',
  amount INT NOT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'pending' COMMENT 'pending＝等待付款、paid＝已付款、failed＝付款失敗',
  ecpay_trade_no VARCHAR(20) NOT NULL DEFAULT '' COMMENT '綠界的交易編號 TradeNo',
  pay_type VARCHAR(30) NOT NULL DEFAULT '',
  rtn_code INT NULL,
  rtn_msg VARCHAR(200) NOT NULL DEFAULT '',
  paid_at DATETIME NULL,
  created_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_trade_no (trade_no),
  KEY idx_order (kind, order_no),
  CONSTRAINT fk_paytxn_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandbox (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
