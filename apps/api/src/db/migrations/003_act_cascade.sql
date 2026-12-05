-- 示範環境刪除時，訪客／營主新增的加購活動會一起刪掉；
-- 訂位裡加購這個活動的明細也要跟著刪，不然清理過期示範環境會失敗（外鍵擋住）
ALTER TABLE add_act_orderdet DROP FOREIGN KEY fk_actdet_act;
ALTER TABLE add_act_orderdet ADD CONSTRAINT fk_actdet_act FOREIGN KEY (activity_id) REFERENCES add_act_intro (id) ON DELETE CASCADE
