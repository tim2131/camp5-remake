// 商品查詢共用
const TAGS = ["", "促銷", "主打"];

/** 用法：SELECT ${PRODUCT_FIELDS} WHERE ...，參數放 productParams(sbx, memberId) */
const PRODUCT_FIELDS = `
  p.Pid, p.product_name, p.product_tag, p.product_price, p.product_price_old, p.product_point, p.product_intro,
  p.product_feats, p.product_spec, p.product_stock, pc.name AS cate, pc.id AS cate_id,
  (SELECT img FROM product_color WHERE product_id=p.Pid ORDER BY sort LIMIT 1) AS img,
  p.fav_base + (SELECT COUNT(*) FROM product_fav f JOIN user u ON u.id=f.user_id WHERE f.product_id=p.Pid AND u.sandbox_id=?) AS fav_count,
  p.rate_base_count + (SELECT COUNT(*) FROM product_rate r JOIN user u ON u.id=r.user_id WHERE r.product_id=p.Pid AND u.sandbox_id=? AND r.valid=1) AS rate_count,
  ROUND((p.rate_base_avg * p.rate_base_count + COALESCE((SELECT SUM(r.product_stars) FROM product_rate r JOIN user u ON u.id=r.user_id WHERE r.product_id=p.Pid AND u.sandbox_id=? AND r.valid=1), 0))
    / NULLIF(p.rate_base_count + (SELECT COUNT(*) FROM product_rate r JOIN user u ON u.id=r.user_id WHERE r.product_id=p.Pid AND u.sandbox_id=? AND r.valid=1), 0), 1) AS stars,
  (SELECT COUNT(*) FROM product_fav f WHERE f.product_id=p.Pid AND f.user_id=?) AS is_fav
  FROM product p JOIN product_cate_big pc ON pc.id=p.category_id`;

const productParams = (sbx, memberId) => [sbx, sbx, sbx, sbx, memberId || 0];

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

module.exports = { PRODUCT_FIELDS, productParams, shapeProduct, TAGS };
