// 營地查詢共用：哪些營地這位訪客看得到、評分、收藏數、圖片
const connection = require("../utils/db");

/**
 * 訪客看得到的營地：
 * - 所有人共用的營地（sandbox_id 為 NULL），但如果這個沙盒的營主改過它（有複製版本），就改看複製版本
 * - 這個沙盒自己的營地
 */
const VISIBLE = `((c.sandbox_id IS NULL AND NOT EXISTS (SELECT 1 FROM camp s WHERE s.sandbox_id=? AND s.base_cid=c.Cid)) OR c.sandbox_id=?)`;

/** 列表與詳細頁共用的欄位：評分＝示範基數＋這個沙盒會員新寫的評價 */
const CAMP_FIELDS = `
  c.Cid, c.sandbox_id, c.base_cid, c.camp_name, c.camp_tag, c.camp_price, c.camp_price_old, c.camp_add, c.map_x, c.map_y,
  c.camp_note, c.camp_intro, c.camp_intro2, c.altitude, c.pet, c.theme, c.valid, c.campowner_id,
  cc.camp_county, cr.camp_region, ce.camp_item AS env, ce.id AS env_id, cc.Yid AS county_id, cr.id AS region_id,
  p.img1, p.img2, p.img3, p.img4, p.img5, p.img6, p.img7, p.img8,
  (SELECT tc.tent_item FROM tent t JOIN tent_cate1 tc ON tc.id=t.tentcate_id WHERE t.camp_id=c.Cid AND t.valid=1 ORDER BY t.id LIMIT 1) AS main_tent,
  (SELECT GROUP_CONCAT(DISTINCT t.tentcate_id) FROM tent t WHERE t.camp_id=c.Cid AND t.valid=1) AS tent_types,
  c.fav_base + (SELECT COUNT(*) FROM camp_fav f JOIN user u ON u.id=f.user_id WHERE f.camp_id=c.Cid AND u.sandbox_id=?) AS fav_count,
  c.rate_base_count + (SELECT COUNT(*) FROM camp_rate r JOIN user u ON u.id=r.user_id WHERE r.camp_id IN (c.Cid, COALESCE(c.base_cid, 0)) AND u.sandbox_id=? AND r.valid=1) AS rate_count,
  ROUND((c.rate_base_avg * c.rate_base_count + COALESCE((SELECT SUM(r.camp_stars) FROM camp_rate r JOIN user u ON u.id=r.user_id WHERE r.camp_id IN (c.Cid, COALESCE(c.base_cid, 0)) AND u.sandbox_id=? AND r.valid=1), 0))
    / NULLIF(c.rate_base_count + (SELECT COUNT(*) FROM camp_rate r JOIN user u ON u.id=r.user_id WHERE r.camp_id IN (c.Cid, COALESCE(c.base_cid, 0)) AND u.sandbox_id=? AND r.valid=1), 0), 1) AS stars,
  (SELECT COUNT(*) FROM camp_fav f WHERE f.camp_id=c.Cid AND f.user_id=?) AS is_fav`;

const CAMP_JOINS = `
  FROM camp c
  JOIN camp_county cc ON cc.Yid=c.campcounty_id
  JOIN camp_region cr ON cr.id=c.campregion_id
  JOIN camp_cate1 ce ON ce.id=c.campcate1_id
  LEFT JOIN camp_pic p ON p.camp_id=c.Cid`;

const fieldParams = (sbx, memberId) => [sbx, sbx, sbx, sbx, memberId || 0];

const TAGS = ["", "促銷", "主打"];
/** 整理成前端用的格式 */
function shapeCamp(r) {
  return {
    id: r.Cid,
    name: r.camp_name,
    tag: TAGS[r.camp_tag] || null,
    price: r.camp_price,
    old: r.camp_price_old || 0,
    addr: r.camp_add,
    county: r.camp_county,
    region: r.camp_region + "部",
    env: r.env,
    tent: r.main_tent || "",
    tentTypes: String(r.tent_types || "").split(",").filter(Boolean).map(Number),
    stars: Number(r.stars || 0),
    rv: Number(r.rate_count || 0),
    fav: Number(r.fav_count || 0),
    isFav: !!Number(r.is_fav),
    alt: r.altitude,
    pet: !!r.pet,
    theme: r.theme,
    imgs: [r.img1, r.img2, r.img3, r.img4, r.img5, r.img6, r.img7, r.img8].filter(Boolean),
    map: { x: Number(r.map_x), y: Number(r.map_y) },
    valid: r.valid,
  };
}

/** 依 id 找一個看得到的營地；如果是被這個沙盒改過的原始營地，回傳複製版本 */
async function findVisibleCamp(campId, sbx, memberId, { includeHidden = false } = {}) {
  const [rows] = await connection.query(
    `SELECT ${CAMP_FIELDS} ${CAMP_JOINS}
     WHERE (c.Cid=? OR (c.sandbox_id=? AND c.base_cid=?)) AND ${VISIBLE} ${includeHidden ? "" : "AND c.valid=1"}
     ORDER BY c.sandbox_id IS NULL LIMIT 1`,
    [...fieldParams(sbx, memberId), campId, sbx, campId, sbx, sbx],
  );
  return rows[0] || null;
}

module.exports = { VISIBLE, CAMP_FIELDS, CAMP_JOINS, fieldParams, shapeCamp, findVisibleCamp, TAGS };
