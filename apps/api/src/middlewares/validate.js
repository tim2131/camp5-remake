// express-validator 的結果檢查（沿用原本註冊的寫法：回傳第一個錯誤訊息）
const { validationResult } = require("express-validator");
module.exports = function validate(req, res, next) {
  const r = validationResult(req);
  if (!r.isEmpty()) {
    const e = r.array()[0];
    return res.status(422).json({ error: { code: "VALIDATION", message: e.msg, field: e.path } });
  }
  next();
};
