// 建置時：
// 1. 只留下網站真的用到的 Bootstrap 樣式（bootstrap.scss 編出來約 100KB，大部分是沒用到的格線與工具類別）
//    只處理 Bootstrap 那一份，網站自己的 style.css／admin.css 不動
// 2. 自動加上各瀏覽器的前綴（-webkit-、-moz-…），支援範圍見 package.json 的 browserslist
const purge = require("@fullhuman/postcss-purgecss");
const onlyBootstrap = (plugin) => {
  const p = plugin;
  return { postcssPlugin: "purge-bootstrap", OnceExit(root, helpers) { if (/bootstrap\.scss/.test(root.source?.input?.file || "")) return p.OnceExit(root, helpers); } };
};
module.exports = {
  plugins: [
    process.env.NODE_ENV === "production" && onlyBootstrap(purge({
      content: ["./index.html", "./src/**/*.{js,jsx}"],
      // 一定要留的：根元素、下拉選單打開的 show、Reboot 的基本元素
      safelist: { standard: ["html", "body", "show", /^:root/], deep: [/data-bs-theme/] },
      defaultExtractor: (c) => c.match(/[\w-/:%.]+(?<!:)/g) || [],
    })),
    require("autoprefixer"),
  ].filter(Boolean),
};
