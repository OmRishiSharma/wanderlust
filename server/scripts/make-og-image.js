// Generates the default social-share image (public/og-default.png, 1200x630).
//   node scripts/make-og-image.js
const path = require("path");
const sharp = require("sharp");

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fe424d"/>
      <stop offset="0.6" stop-color="#ff7a59"/>
      <stop offset="1" stop-color="#ffb36b"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1040" cy="90" r="260" fill="#ffffff" opacity="0.12"/>
  <circle cx="140" cy="600" r="200" fill="#ffffff" opacity="0.10"/>
  <g transform="translate(96 150)">
    <path d="M 60,0 C 34,0 13,21 13,48 C 13,75 46,101 57,108 C 59,109.5 61,109.5 63,108 C 74,101 107,75 107,48 C 107,21 86,0 60,0 Z" fill="#ffffff"/>
    <circle cx="60" cy="35" r="7" fill="#fe424d"/>
    <path d="M 35,58 L 45,73 L 60,52 L 75,73 L 85,58" fill="none" stroke="#fe424d" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <text x="96" y="370" font-family="Georgia, 'Times New Roman', serif" font-size="128" font-weight="700" fill="#ffffff">Wanderlust</text>
  <text x="100" y="445" font-family="Arial, Helvetica, sans-serif" font-size="44" fill="#ffffff" opacity="0.95">Find a place that feels like somewhere else.</text>
  <text x="100" y="540" font-family="Arial, Helvetica, sans-serif" font-size="30" fill="#ffffff" opacity="0.85">Unique stays · Real hosts · Book in seconds</text>
</svg>`;

sharp(Buffer.from(svg))
    .png({ compressionLevel: 9, palette: true })
    .toFile(path.join(__dirname, "..", "public", "og-default.png"))
    .then((info) => console.log("og-default.png written:", info.width + "x" + info.height, info.size, "bytes"))
    .catch((err) => {
        console.error(err);
        process.exit(1);
    });
