// 營家小幫手「小蛙」：綠色 Q 版樹蛙（原創插圖，純 SVG，不需要載入圖片）
export default function Frog({ size = 48, className = "" }) {
  return (
    <svg className={className} width={size} height={size} viewBox="4 7.3 56 56" aria-hidden="true" focusable="false">
      <ellipse cx="14" cy="53" rx="8" ry="5" fill="#6FA343"/>
      <ellipse cx="50" cy="53" rx="8" ry="5" fill="#6FA343"/>
      <circle cx="8" cy="56" r="2.2" fill="#9CCB6B"/><circle cx="12" cy="58" r="2.2" fill="#9CCB6B"/>
      <circle cx="56" cy="56" r="2.2" fill="#9CCB6B"/><circle cx="52" cy="58" r="2.2" fill="#9CCB6B"/>
      <ellipse cx="32" cy="45" rx="17" ry="14" fill="#7DB84C"/>
      <ellipse cx="32" cy="48" rx="10.5" ry="8.5" fill="#E6F1C8"/>
      <path d="M21 46 q-3 5 -1 9" stroke="#6FA343" strokeWidth="3.2" strokeLinecap="round" fill="none"/>
      <path d="M43 46 q3 5 1 9" stroke="#6FA343" strokeWidth="3.2" strokeLinecap="round" fill="none"/>
      <circle cx="19.6" cy="56" r="2.4" fill="#9CCB6B"/><circle cx="44.4" cy="56" r="2.4" fill="#9CCB6B"/>
      <ellipse cx="32" cy="30" rx="21" ry="14.5" fill="#8CC556"/>
      <circle cx="20.5" cy="19" r="8.6" fill="#8CC556"/><circle cx="43.5" cy="19" r="8.6" fill="#8CC556"/>
      <circle cx="20.5" cy="19" r="6.4" fill="#fff"/><circle cx="43.5" cy="19" r="6.4" fill="#fff"/>
      <circle cx="21.3" cy="19.8" r="4" fill="#1F2A14"/><circle cx="42.7" cy="19.8" r="4" fill="#1F2A14"/>
      <circle cx="22.6" cy="18.2" r="1.5" fill="#fff"/><circle cx="44" cy="18.2" r="1.5" fill="#fff"/>
      <ellipse cx="18" cy="33" rx="3.2" ry="2" fill="#F39B9B" opacity=".85"/>
      <ellipse cx="46" cy="33" rx="3.2" ry="2" fill="#F39B9B" opacity=".85"/>
      <path d="M25 31 q7 6 14 0" stroke="#2E4A1A" strokeWidth="1.9" fill="none" strokeLinecap="round"/>
      <ellipse cx="27" cy="25" rx="5" ry="2" fill="#fff" opacity=".22"/>
    </svg>
  );
}
