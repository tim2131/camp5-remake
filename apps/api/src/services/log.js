// 操作紀錄：誰（角色、名字）在什麼時候做了什麼（上架、下單、審核…）
const connection = require("../utils/db");
const clientIp = require("../utils/ip");

/** 動作代碼 → 中文名稱與分類（後台篩選用） */
const ACTIONS = {
  "member.signup": ["註冊會員", "帳號"], "member.login": ["會員登入", "帳號"], "owner.signup": ["註冊營主", "帳號"], "owner.login": ["營主登入", "帳號"], "admin.login": ["管理者登入", "帳號"],
  "booking.create": ["訂位", "下單"], "booking.pay": ["訂位付款（綠界測試）", "下單"], "order.pay": ["商品付款（綠界測試）", "下單"], "booking.cancel": ["取消訂位", "下單"], "order.create": ["商品下單", "下單"], "order.ship": ["商品出貨", "下單"], "order.complete": ["訂單完成", "下單"],
  "camp.create": ["新增營地（送審）", "上架"], "camp.update": ["編輯營地", "上架"], "camp.list": ["營地上架", "上架"], "camp.unlist": ["營地下架", "上架"],
  "camp.approve": ["營地審核通過", "上架"], "camp.reject": ["營地退回", "上架"], "camp.suspend": ["營地停權", "上架"], "camp.tag": ["設定營地標籤", "上架"],
  "act.create": ["新增活動", "上架"], "act.update": ["編輯活動", "上架"], "act.list": ["活動上架", "上架"], "act.unlist": ["活動下架", "上架"],
  "product.create": ["新增商品", "上架"], "product.update": ["編輯商品", "上架"], "product.list": ["商品上架", "上架"], "product.unlist": ["商品下架", "上架"], "product.tag": ["設定商品標籤", "上架"],
  "recycle.checkin": ["辦理入住", "回收點數"], "recycle.approve": ["回收審核通過", "回收點數"], "recycle.reject": ["回收退回", "回收點數"],
  "points.adjust": ["調整會員點數", "回收點數"], "coupon.claim": ["領取優惠券", "其他"], "promo.create": ["建立優惠代碼", "其他"], "promo.toggle": ["優惠代碼啟用／停用", "其他"],
  "review.create": ["撰寫評價", "其他"], "review.hide": ["隱藏評價", "其他"], "review.show": ["恢復評價", "其他"],
  "member.unlock": ["解除會員鎖定", "帳號"], "profile.update": ["修改資料", "帳號"], "message.handle": ["處理客服訊息", "其他"],
};

/**
 * 寫一筆紀錄。conn 可以是交易中的連線；失敗不影響主要動作。
 * who: { role: 'member'|'owner'|'admin', id, name }
 */
async function logAct(req, who, action, target = "", detail = "", conn = connection, at = null) {
  try {
    await conn.execute(
      "INSERT INTO activity_log (sandbox_id, role, actor_id, actor_name, action, target, detail, ip, created_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, NOW()))",
      [req.sandbox?.id || req.sbx, who.role, who.id || null, String(who.name || "").slice(0, 50), action, String(target).slice(0, 80), String(detail).slice(0, 255), req.ip ? clientIp(req) : "", at],
    );
  } catch (e) {
    console.error("logAct", e.message);
  }
}

const asMember = (req) => ({ role: "member", id: req.member?.id || req.session?.member?.id, name: req.member?.name || req.session?.member?.name });
const asOwner = (req) => ({ role: "owner", id: req.campmember?.id || req.session?.campmember?.id, name: req.campmember?.name || req.session?.campmember?.name });
const asAdmin = (req) => ({ role: "admin", id: req.admin?.id || req.session?.admin?.id, name: req.admin?.name || req.session?.admin?.name });

module.exports = { logAct, ACTIONS, asMember, asOwner, asAdmin };
