// 圖示（固定的 SVG 字串，不含任何使用者輸入，所以可以直接當 HTML 插入）
const sv = (p, vb = 24, sw = 1.6) => `<svg viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
export const I = {
  search: sv('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>'),
  cart: sv('<path d="M3 4h2.2l2.3 11h10.8L21 7.5H6.4"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>'),
  menu: sv('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  close: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
  left: sv('<path d="M15 5l-7 7 7 7"/>'),
  right: sv('<path d="M9 5l7 7-7 7"/>'),
  arrowR: sv('<path d="M4 12h15M14 6l6 6-6 6"/>'),
  up: sv('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20.3s-7.6-4.6-9.2-9.4C1.6 7.2 4 4 7.3 4c2 0 3.6 1.1 4.7 2.7C13.1 5.1 14.7 4 16.7 4 20 4 22.4 7.2 21.2 10.9 19.6 15.7 12 20.3 12 20.3z" fill="none" stroke="#F39B9B" stroke-width="1.6"/></svg>',
  heartO: sv('<path d="M12 20s-7-4.3-8.6-8.8C2.3 7.6 4.6 4.5 7.6 4.5c1.9 0 3.4 1 4.4 2.5 1-1.5 2.5-2.5 4.4-2.5 3 0 5.3 3.1 4.2 6.7C19 15.7 12 20 12 20z"/>'),
  check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 24, 2),
  user: sv('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  leaf: sv('<path d="M5 19C5 10 11 4 20 4c0 9-6 15-15 15z"/><path d="M5 19l8-8"/>'),
  tent: sv('<path d="M3 20L12 4l9 16H3z"/><path d="M12 4v16M9 20l3-6 3 6"/>'),
  bag: sv('<path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 016 0v2"/>'),
  coupon: sv('<path d="M3 8a2 2 0 002-2h14a2 2 0 002 2v2a2 2 0 000 4v2a2 2 0 00-2 2H5a2 2 0 00-2-2v-2a2 2 0 000-4V8z"/><path d="M10 6v12" stroke-dasharray="2 2"/>'),
  gift: sv('<rect x="3" y="8" width="18" height="5"/><path d="M5 13v8h14v-8M12 8v13M12 8S9 3 7 5s3 3 5 3zm0 0s3-5 5-3-3 3-5 3z"/>'),
  pen: sv('<path d="M4 20l4-1 11-11-3-3L5 16l-1 4zM14 6l3 3"/>'),
  lock: sv('<rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V8a4 4 0 018 0v3"/>'),
  out: sv('<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>'),
  grid: sv('<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>'),
  list: sv('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  recycle: sv('<path d="M7 19H4l3-5M17 19h3l-3-5M12 4l-2 3.5M12 4l2 3.5M8.5 9.5L12 4l3.5 5.5M9 19h6"/>'),
  truck: sv('<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>'),
  shield: sv('<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/>'),
  cal: sv('<rect x="4" y="5" width="16" height="15"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  pin: '<svg viewBox="0 0 34 44"><path d="M17 43S3 26 3 16a14 14 0 0128 0c0 10-14 27-14 27z" fill="#C15F2E"/><circle cx="17" cy="16" r="6" fill="#fff"/></svg>',
  filter: sv('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  upload: sv('<path d="M12 16V5M7 10l5-5 5 5M5 19h14"/>'),
  trash: sv('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'),
  users: sv('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.6 3.5-5.5 6.5-5.5s5.5 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.8c1.8.7 3 2.4 3.5 5.2"/>'),
  mail: sv('<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3.5 6l8.5 7 8.5-7"/>'),
  starO: sv('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>'),
  clock: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'),
  box: sv('<path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9"/>'),
  store: sv('<path d="M4 9.5V20h16V9.5M3 9.5l1.5-5.5h15L21 9.5c0 1.4-1.1 2.5-2.5 2.5S16 10.9 16 9.5c0 1.4-1.1 2.5-2.5 2.5h-3C9.1 12 8 10.9 8 9.5 8 10.9 6.9 12 5.5 12S3 10.9 3 9.5z"/><path d="M10 20v-5h4v5"/>'),
  home: sv('<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>'),
  ext: sv('<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'),
  google: '<svg viewBox="0 0 24 24"><path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 01-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" fill="#4285F4"/><path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0012 22z" fill="#34A853"/><path d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 000 9.2L6.4 14z" fill="#FBBC05"/><path d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 003.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1z" fill="#EA4335"/></svg>',
  fb: '<svg viewBox="0 0 24 24"><path d="M22 12a10 10 0 10-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.3v7A10 10 0 0022 12z" fill="#1877F2"/></svg>',
  yt: sv('<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>'),
  ig: sv('<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r=".8" fill="currentColor"/>'),
  fbl: sv('<path d="M14 8h3V4h-3a4 4 0 00-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>'),
  okc: '<svg class="okmark" viewBox="0 0 110 110"><circle cx="55" cy="55" r="50" fill="none" stroke="#6A6842" stroke-width="3"/><path d="M33 56l15 15 30-31" fill="none" stroke="#C15F2E" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  warn: '<svg class="ic w" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M32 8L58 54H6z" stroke-linejoin="round"/><path d="M32 26v13M32 46v1" stroke-linecap="round"/></svg>',
  okm: '<svg class="ic" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="32" cy="32" r="26"/><path d="M20 33l8 8 16-17" stroke="#C15F2E" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  lockm: '<svg class="ic" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="14" y="28" width="36" height="26" rx="2"/><path d="M22 28v-8a10 10 0 0120 0v8"/><circle cx="32" cy="41" r="3" fill="currentColor"/></svg>',
};
const star = (c) => `<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" fill="${c}"/></svg>`;
export const STAR_ON = star("#FFBA34");
export const STAR_OFF = star("#DDD7CB");

/** <Icon n="cart" w={16} /> */
export function Icon({ n, w, style, className }) {
  let s = I[n] || "";
  if (w) s = s.replace("<svg", `<svg width="${Number(w)}"`);
  return <span className={"ico" + (className ? " " + className : "")} style={{ display: "contents", ...style }} dangerouslySetInnerHTML={{ __html: s }} />;
}
