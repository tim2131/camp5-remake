// 營家小幫手「小角」：Q 版獨角仙（原創插圖，純 SVG，不需要載入圖片）
export default function Beetle({ size = 48, className = "" }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <g stroke="#3B2614" strokeWidth="2.2" strokeLinecap="round" fill="none">
          <path d="M17 38 l-6 -3"/><path d="M16 45 l-7 1"/><path d="M19 52 l-5 5"/>
          <path d="M47 38 l6 -3"/><path d="M48 45 l7 1"/><path d="M45 52 l5 5"/>
        </g>
        <ellipse cx="32" cy="44" rx="17" ry="15.5" fill="#5A3B22"/>
        <path d="M32 30 V59" stroke="#3B2614" strokeWidth="1.6"/>
        <ellipse cx="25" cy="40" rx="4.5" ry="7" fill="#fff" opacity=".18" transform="rotate(18 25 40)"/>
        <path d="M27 17 C27.5 11 29.5 6.5 26.8 1.8 C29.6 2 31 3.6 31.6 5.6 C32.6 3.8 34.4 2.8 36.6 3.2 C34.4 5.6 35.6 11 37 17 Z" fill="#3F2816"/><path d="M30.2 14.5 C30.6 11 31.4 8.6 31.2 6.8" stroke="#fff" strokeOpacity=".3" strokeWidth="1.3" fill="none" strokeLinecap="round"/>
        <circle cx="32" cy="25" r="13" fill="#6B4428"/>
        <ellipse cx="27" cy="19" rx="4" ry="2.4" fill="#fff" opacity=".2"/>
        <circle cx="26.5" cy="26" r="4.6" fill="#fff"/><circle cx="37.5" cy="26" r="4.6" fill="#fff"/>
        <circle cx="27.2" cy="26.8" r="2.7" fill="#22170D"/><circle cx="38.2" cy="26.8" r="2.7" fill="#22170D"/>
        <circle cx="28.2" cy="25.6" r="1" fill="#fff"/><circle cx="39.2" cy="25.6" r="1" fill="#fff"/>
        <ellipse cx="21.5" cy="31.5" rx="2.6" ry="1.6" fill="#F39B9B" opacity=".85"/>
        <ellipse cx="42.5" cy="31.5" rx="2.6" ry="1.6" fill="#F39B9B" opacity=".85"/>
        <path d="M29.6 32 q2.4 2.2 4.8 0" stroke="#22170D" strokeWidth="1.6" fill="none" strokeLinecap="round"/>
        <path d="M44 14 c4 -5 9 -4 10 -3 c-1 5 -6 7 -10 3 z" fill="#8C9A55"/><path d="M44 14 l6 -2.6" stroke="#5E6B33" strokeWidth="1" strokeLinecap="round"/>
    </svg>
  );
}
