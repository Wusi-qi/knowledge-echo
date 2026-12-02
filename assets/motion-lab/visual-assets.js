'use strict';

// Mount once in the stage SVG so the same artwork also works when opened from disk.
function mountMotionArtwork(scene) {
  const sprite = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="membrane-core" x2="0" y2="1">
      <stop stop-color="#c8b5e5"/>
      <stop offset=".22" stop-color="#eee3fa"/>
      <stop offset=".51" stop-color="#decef1"/>
      <stop offset=".79" stop-color="#f0e5fa"/>
      <stop offset="1" stop-color="#ab94ce"/>
    </linearGradient>
    <linearGradient id="lipid-tails" x2="0" y2="1">
      <stop stop-color="#af95d1"/>
      <stop offset="1" stop-color="#d2bde9"/>
    </linearGradient>
    <radialGradient id="lipid-head" cx=".3" cy=".22" r=".83">
      <stop stop-color="#fffaff"/>
      <stop offset=".47" stop-color="#e3d3f5"/>
      <stop offset=".83" stop-color="#c3a9e4"/>
      <stop offset="1" stop-color="#a78bcf"/>
    </radialGradient>
    <g id="lipid">
      <path d="M-3 5C-4 12-7 14-5 20m8-15c-1 7 4 10 2 15" fill="none" stroke="url(#lipid-tails)" stroke-width="2.3" stroke-linecap="round"/>
      <circle r="6.8" fill="url(#lipid-head)" stroke="#ad91d1" stroke-width=".65"/>
      <path d="M-4.4-2.6Q-2.8-5.4.5-5" fill="none" stroke="#fff" stroke-opacity=".72" stroke-linecap="round"/>
    </g>
    <pattern id="lipid-row" width="19" height="26" patternUnits="userSpaceOnUse">
      <use href="#lipid" transform="translate(9.5 7)"/>
    </pattern>
    <radialGradient id="adenosine-glaze" cx=".27" cy=".18" r=".84">
      <stop stop-color="#fbf0ff"/>
      <stop offset=".32" stop-color="#d9bbff"/>
      <stop offset=".69" stop-color="#a783df"/>
      <stop offset="1" stop-color="#7752b4"/>
    </radialGradient>
    <radialGradient id="caffeine-glaze" cx=".25" cy=".16" r=".88">
      <stop stop-color="#fff5ce"/>
      <stop offset=".34" stop-color="#ffda8e"/>
      <stop offset=".73" stop-color="#e9aa54"/>
      <stop offset="1" stop-color="#b87539"/>
    </radialGradient>
    <linearGradient id="receptor-glaze" x1="0" y1="0" x2=".85" y2="1">
      <stop stop-color="#f0fff8"/>
      <stop offset=".31" stop-color="#b7ddd3"/>
      <stop offset=".64" stop-color="#7eaca9"/>
      <stop offset="1" stop-color="#4e7c87"/>
    </linearGradient>
    <linearGradient id="receptor-socket" x2="0" y2="1">
      <stop stop-color="#517a86"/>
      <stop offset="1" stop-color="#a6ceca"/>
    </linearGradient>
    <linearGradient id="signal-glaze" x2="0" y2="1">
      <stop stop-color="#e8d5ff"/>
      <stop offset=".5" stop-color="#b88ded"/>
      <stop offset="1" stop-color="#855cc4"/>
    </linearGradient>
    <radialGradient id="pulse-glaze" cx=".34" cy=".29" r=".73">
      <stop stop-color="white"/>
      <stop offset=".44" stop-color="#f0ddff"/>
      <stop offset="1" stop-color="#9b6ad5"/>
    </radialGradient>

    <radialGradient id="contact-violet">
      <stop stop-color="#f8eeff" stop-opacity=".85"/>
      <stop offset=".49" stop-color="#d5b5fa" stop-opacity=".48"/>
      <stop offset="1" stop-color="#c5a1f0" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="contact-gold">
      <stop stop-color="#fff5c3" stop-opacity=".88"/>
      <stop offset=".5" stop-color="#ffd888" stop-opacity=".46"/>
      <stop offset="1" stop-color="#ffdc9a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="trail-gold">
      <stop stop-color="#df9e4f" stop-opacity=".78"/>
      <stop offset="1" stop-color="#f7d695" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <symbol id="adenosine" viewBox="-24 -24 48 48">
    <ellipse cx="1" cy="16" rx="13" ry="4" fill="#58387e" opacity=".15"/>
    <path d="M-15 2C-17-5-11-13-6-13C-2-18 6-17 10-13C17-11 19-3 16 2C16 10 10 15 4 14C-2 18-11 14-13 9Z" fill="url(#adenosine-glaze)" stroke="#805ab8" stroke-width=".7"/>
    <path d="M-11-4Q-11-10-5-11Q0-14 5-13" fill="none" stroke="#fff7ff" stroke-opacity=".84" stroke-width="1.7" stroke-linecap="round"/>
    <ellipse cx="-4" cy="-8" rx="5.4" ry="3" fill="white" opacity=".19" transform="rotate(-24)"/>
  </symbol>

  <symbol id="caffeine" viewBox="-24 -24 48 48">
    <ellipse cx="1" cy="16" rx="13" ry="4" fill="#825028" opacity=".16"/>
    <path d="M-15-7Q-14-12-8-13L-1-16Q2-17 6-14L13-10Q17-8 17-3L16 7Q16 10 12 12L4 16Q1 17-3 15L-12 11Q-16 9-17 3Z" fill="url(#caffeine-glaze)" stroke="#bc7c42" stroke-width=".7"/>
    <path d="M-13-5Q-12-9-8-10L-1-13Q1-14 4-12" fill="none" stroke="#fff9df" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M7 12L12 9Q14 8 14 5" fill="none" stroke="#ffe4ae" opacity=".66" stroke-linecap="round"/>
  </symbol>

  <symbol id="cell-membrane" viewBox="0 0 664 78">
    <ellipse cx="332" cy="68" rx="304" ry="8" fill="#6c508f" opacity=".12"/>
    <rect x="2" y="10" width="660" height="62" rx="22" fill="#a892c8" stroke="#a48cbe"/>
    <path d="M24 65Q39 70 65 70H603Q631 70 641 65" fill="none" stroke="#f2e6fb" stroke-opacity=".62" stroke-width="1.5"/>
    <rect x="1" y="4" width="662" height="62" rx="23" fill="url(#membrane-core)" stroke="#bca8d8"/>
    <path d="M12 34H652" stroke="#b29ad6" stroke-opacity=".36" stroke-width="9" stroke-linecap="round"/>
    <path d="M26 32H638" stroke="#f8effc" stroke-opacity=".56" stroke-width="1.4" stroke-linecap="round"/>
    <rect x="10" y="6" width="644" height="25" rx="12" fill="url(#lipid-row)"/>
    <rect x="10" y="6" width="644" height="25" rx="12" fill="url(#lipid-row)" transform="translate(0 70) scale(1 -1)"/>
    <path d="M16 12Q23 5 41 5H625Q641 5 648 12" fill="none" stroke="white" stroke-opacity=".64" stroke-linecap="round"/>
  </symbol>

  <symbol id="receptor" viewBox="-46 0 92 104">
    <ellipse cx="3" cy="81" rx="35" ry="11" fill="#504967" opacity=".19"/>
    <path d="M-31 20Q-26 11-18 15Q-12 17-12 27V48Q-12 61 0 61Q12 61 12 48V27Q12 15 22 15Q35 14 36 28L35 54C34 77 22 87 2 88C-20 89-36 78-37 54V32Q-37 24-31 20Z" fill="#547984" stroke="#507782" stroke-width="1.1"/>
    <path d="M-30 14Q-25 5-17 10Q-11 12-11 23V45Q-11 58 0 58Q11 58 11 45V23Q11 10 22 10Q34 9 35 23L34 48C34 70 22 82 1 82C-19 83-35 72-36 48V26Q-36 18-30 14Z" fill="url(#receptor-glaze)" stroke="#719d9f" stroke-width="1.15"/>
    <path d="M-15 26V46Q-15 62 0 64Q15 61 15 46V26L11 23V45Q11 57 0 58Q-11 58-11 45V23Z" fill="url(#receptor-socket)" opacity=".82"/>
    <path d="M-31 26Q-31 16-23 14M-30 39V48Q-29 65-17 72M16 17Q20 13 25 15" fill="none" stroke="#ecfff9" stroke-opacity=".8" stroke-width="2" stroke-linecap="round"/>
    <path d="M8 72Q23 69 28 56" fill="none" stroke="#dfefe8" stroke-opacity=".42" stroke-width="2" stroke-linecap="round"/>
  </symbol>

  <symbol id="signal-arrow" viewBox="-20 0 40 72">
    <path d="M-5 9Q-5 4 0 4Q5 4 5 9V47H12Q16 47 13 51L3 64Q0 68-3 64L-13 51Q-16 47-12 47H-5Z" transform="translate(0 3)" fill="#7650a8" opacity=".23"/>
    <path d="M-5 9Q-5 4 0 4Q5 4 5 9V47H12Q16 47 13 51L3 64Q0 68-3 64L-13 51Q-16 47-12 47H-5Z" fill="url(#signal-glaze)" stroke="#9a6ccf" stroke-width=".8"/>
    <path d="M-2 10V44" stroke="#fff1ff" stroke-opacity=".69" stroke-width="1.4" stroke-linecap="round"/>
  </symbol>

  <symbol id="signal-pulse" viewBox="-10 -10 20 20">
    <circle r="8.5" fill="#dec4ff" opacity=".42"/>
    <circle r="5.6" fill="url(#pulse-glaze)" stroke="#ae81de" stroke-width=".6"/>
  </symbol>

  <symbol id="face-calm" viewBox="-20 -20 40 40">
    <g fill="#4d3568">
      <ellipse cx="-5.7" cy="-.5" rx="1.55" ry="2.1"/>
      <ellipse cx="5.7" cy="-.5" rx="1.55" ry="2.1"/>
    </g>
    <path d="M-2.7 4.1Q0 6.7 2.7 4.1" fill="none" stroke="#67467e" stroke-width="1.15" stroke-linecap="round"/>
    <ellipse cx="-9.2" cy="4" rx="2.8" ry="1.35" fill="#edb4cc" opacity=".8"/>
    <ellipse cx="9.2" cy="4" rx="2.8" ry="1.35" fill="#edb4cc" opacity=".8"/>
  </symbol>

  <symbol id="face-rest" viewBox="-20 -20 40 40">
    <path d="M-8 1.8q2.2 2.2 4.4 0M3.6 1.8q2.2 2.2 4.4 0M-2.7 6q2.7 2.6 5.4 0" fill="none" stroke="#593d76" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M-11 5h3m16 0h3" stroke="#e9b0cb" stroke-width="1.9" stroke-linecap="round"/>
  </symbol>

  <symbol id="face-bright" viewBox="-20 -20 40 40">
    <g fill="#654229">
      <ellipse cx="-5.7" cy="0" rx="1.65" ry="2.15"/>
      <ellipse cx="5.7" cy="-.5" rx="1.65" ry="2.15"/>
      <path d="M-3.4 3.9Q0 5 3.4 3.7Q2.9 8.3 0 8.4Q-2.7 8.2-3.4 3.9Z"/>
    </g>
    <path d="M-7.5-4.9l2.8-.8M4.6-5.8l2.8.6" stroke="#9e612e" stroke-width="1" stroke-linecap="round"/>
    <path d="M-11 4h3m16 0h3" stroke="#df9562" stroke-width="1.9" opacity=".69" stroke-linecap="round"/>
  </symbol>

  <symbol id="face-focus" viewBox="-20 -20 40 40">
    <path d="M-8 1.7q2-3.1 4.2-.5m7.6 0q1.9-2.6 4.2.5M-2.6 5q2.6 2 5.2-.4" fill="none" stroke="#6b4227" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M-11 4h3m16 0h3" stroke="#e69662" stroke-width="1.7" stroke-linecap="round"/>
  </symbol>

  <symbol id="binding-halo" viewBox="-50 -45 100 90">
    <ellipse rx="49" ry="43" fill="url(#contact-violet)"/>
    <ellipse rx="18" ry="14" fill="none" stroke="#f8eeff" stroke-width="1"/>
  </symbol>

  <symbol id="caffeine-halo" viewBox="-50 -45 100 90">
    <ellipse rx="49" ry="43" fill="url(#contact-gold)"/>
    <ellipse rx="18" ry="14" fill="none" stroke="#fff1d2" stroke-width="1"/>
  </symbol>

  <symbol id="signal-ripple" viewBox="-30 -12 60 24">
    <ellipse rx="26" ry="8" fill="#c7a2eb" fill-opacity=".09" stroke="#a27bd0" stroke-width="1.65"/>
    <path d="M-19-4Q0-11 19-4" fill="none" stroke="#f9edff" stroke-width="1.35" stroke-linecap="round"/>
  </symbol>

  <symbol id="motion-trail" viewBox="0 -12 68 24">
    <path d="M2-6Q29-10 66-1Q34-4 3-1Z" fill="url(#trail-gold)"/>
    <path d="M4 3Q28 1 57 8Q28 5 8 6Z" fill="url(#trail-gold)" opacity=".55"/>
  </symbol>

  <symbol id="knowledge-label" viewBox="0 0 310 40">
    <rect x="4" y="6" width="302" height="31" rx="15.5" fill="#6a4e92" opacity=".10"/>
    <rect x="1" y="1" width="308" height="33" rx="16.5" fill="#fcf8ff" stroke="#ddcdee"/>
  </symbol>
</svg>`, 'image/svg+xml').documentElement;
  const definitions = sprite.querySelector('defs');
  definitions.append(...sprite.querySelectorAll('symbol'));
  scene.prepend(document.importNode(definitions, true));
}
