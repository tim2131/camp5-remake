// 營家小幫手：POST /api/assistant { q, history }
const express = require("express");
const { body } = require("express-validator");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const connection = require("../utils/db");
const config = require("../utils/config");
const clientIp = require("../utils/ip");
const validate = require("../middlewares/validate");
const { HttpError } = require("../utils/errors");
const { today } = require("../utils/format");
const { answer } = require("../services/assistant");

const router = express.Router();
const perDay = () => Number(process.env.ASSISTANT_PER_DAY || 30); // 每個示範環境每天可以問幾題

const limiter = rateLimit({
  windowMs: 60e3, limit: 12, standardHeaders: "draft-8", legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(clientIp(req)),
  skip: () => config.isTest || process.env.NO_RATE_LIMIT === "1",
  message: { error: { code: "RATE_LIMIT", message: "問得太快了，休息一下再問我吧" } },
});

router.post("/assistant", limiter,
  body("q").isString().trim().isLength({ min: 1, max: 200 }).withMessage("請輸入 1～200 字的問題"),
  body("history").optional().isArray({ max: 8 }),
  validate,
  async (req, res) => {
    const sbx = req.sandbox.id, day = today(), PER_DAY = perDay();
    const [[u]] = await connection.execute("SELECT n FROM assistant_usage WHERE sandbox_id=? AND day=?", [sbx, day]);
    if (u && u.n >= PER_DAY) throw new HttpError(429, `今天已經問了 ${PER_DAY} 題，明天再來找我聊吧`, "ASSIST_LIMIT");
    await connection.execute("INSERT INTO assistant_usage (sandbox_id, day, n) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE n = n + 1", [sbx, day]);
    const history = (req.body.history || [])
      .filter((h) => h && (h.role === "user" || h.role === "bot") && typeof h.text === "string")
      .slice(-6).map((h) => ({ role: h.role, text: h.text.slice(0, 400) }));
    const mid = req.session?.member?.sandbox === sbx ? req.session.member.id : 0;
    const r = await answer({ sbx, mid, q: req.body.q, history });
    res.json({ ...r, left: Math.max(0, PER_DAY - ((u && u.n) || 0) - 1) });
  });

module.exports = router;
