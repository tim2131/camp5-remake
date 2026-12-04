// 商品查詢共用
const TAGS = ["", "促銷", "主打"];
const { RVIS } = require("./camps");

/** 用法：SELECT ${PRODUCT_FIELDS} WHERE ...，參數放 productParams(sbx, memberId) */
const PRODUCT_FIELDS = `
  p.Pid, p.base_pid, p.sandbox_id, p.valid, p.product_name, p.product_tag, p.product_price, p.product_price_old, p.product_point, p.product_intro,
  p.product_feats, p.product_spec, p.product_stock, pc.name AS cate, pc.id AS cate_id,
  (SELECT img FROM product_color WHERE product_id=p.Pid ORDER BY sort LIMIT 1) AS img,
  p.fav_base + (SELECT COUNT(*) FROM product_fav f JOIN user u ON u.id=f.user_id WHERE f.product_id=p.Pid AND u.sandbox_id=?) AS fav_count,
  (SELECT COUNT(*) FROM product_rate r LEFT JOIN user u ON u.id=r.user_id
    WHERE r.product_id IN (p.Pid, COALESCE(p.base_pid, 0)) AND r.valid=1 AND ${RVIS("product")}) AS rate_count,
  (SELECT ROUND(AVG(r.product_stars), 1) FROM product_rate r LEFT JOIN user u ON u.id=r.user_id
    WHERE r.product_id IN (p.Pid, COALESCE(p.base_pid, 0)) AND r.valid=1 AND ${RVIS("product")}) AS stars,
  (SELECT COUNT(*) FROM product_fav f WHERE f.product_id=p.Pid AND f.user_id=?) AS is_fav
  FROM product p JOIN product_cate_big pc ON pc.id=p.category_id`;

const productParams = (sbx, memberId) => [sbx, sbx, sbx, sbx, sbx, memberId || 0];

/** 這個沙盒看得到的商品：共用商品（沙盒裡改過的換成複製版本）＋沙盒自己新增的（參數：sbx, sbx） */
const PVIS = `((p.sandbox_id IS NULL AND NOT EXISTS (SELECT 1 FROM product s WHERE s.sandbox_id=? AND s.base_pid=p.Pid)) OR p.sandbox_id=?)`;

function shapeProduct(r) {
  return {
    id: r.Pid,
    name: r.product_name,
    cat: r.cate,
    catId: r.cate_id,
    tag: TAGS[r.product_tag] || null,
    price: r.product_price,
    old: r.product_price_old || 0,
    pts: r.product_point,
    img: r.img,
    stock: r.product_stock,
    stars: Number(r.stars || 0),
    rv: Number(r.rate_count || 0),
    fav: Number(r.fav_count || 0),
    isFav: !!Number(r.is_fav),
  };
}

module.exports = { PRODUCT_FIELDS, productParams, shapeProduct, TAGS, PVIS };
