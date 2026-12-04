// express-validator 的結果檢查（沿用原本註冊的寫法：回傳第一個錯誤訊息）
// 沒有自訂訊息的欄位不會回傳英文的 "Invalid value"，改成看得懂的中文
const { validationResult } = require("express-validator");
const FIELD = {
  pts: "環保集點說明", img: "照片", address: "地址", bank: "撥款帳戶", gender: "性別", color: "顏色", size: "規格", qty: "數量", redeem: "兌換方式",
  note: "備註", pet: "寵物友善", old: "原價", tag: "標籤", feats: "商品特色", spec: "尺寸規格", valid: "上架狀態", hidden: "顯示狀態", handled: "處理狀態",
  approve: "審核結果", items: "回收物", role: "身分", provider: "登入方式", credential: "登入憑證",
};
module.exports = function validate(req, res, next) {
  const r = validationResult(req);
  if (!r.isEmpty()) {
    const e = r.array()[0];
    const key = String(e.path || "").replace(/\[\d+\].*$/, "").split(".")[0];
    const message = e.msg && e.msg !== "Invalid value" ? e.msg : `${FIELD[key] || "資料"}格式不正確，請檢查後再試一次`;
    return res.status(422).json({ error: { code: "VALIDATION", message, field: e.path } });
  }
  next();
};
