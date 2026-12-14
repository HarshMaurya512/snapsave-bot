import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const assetsDir = path.resolve('assets');
fs.mkdirSync(assetsDir, { recursive: true });

function buildBotSvg(paused = false) {
  const gradStart = paused ? '#64748b' : '#2563eb';
  const gradEnd = paused ? '#475569' : '#06b6d4';
  const eyeColor = paused ? '#fbbf24' : '#38bdf8';
  const badge = paused
    ? `<rect x="172" y="172" width="60" height="60" rx="18" fill="#f59e0b" stroke="#0f172a" stroke-width="8"/>
       <rect x="190" y="188" width="9" height="28" rx="4" fill="#0f172a"/>
       <rect x="205" y="188" width="9" height="28" rx="4" fill="#0f172a"/>`
    : `<circle cx="204" cy="204" r="24" fill="#10b981" stroke="#0f172a" stroke-width="8"/>`;

  return `
<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${gradStart}"/>
      <stop offset="100%" stop-color="${gradEnd}"/>
    </linearGradient>
    <linearGradient id="visor" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>

  <!-- Squircle background -->
  <rect x="16" y="16" width="224" height="224" rx="56" fill="url(#bg)"/>

  <!-- Viewfinder corners -->
  <path d="M52 84 V60 A8 8 0 0 1 60 52 H84" fill="none" stroke="rgba(255,255,255,0.78)" stroke-width="10" stroke-linecap="round"/>
  <path d="M172 52 H196 A8 8 0 0 1 204 60 V84" fill="none" stroke="rgba(255,255,255,0.78)" stroke-width="10" stroke-linecap="round"/>
  <path d="M52 172 V196 A8 8 0 0 0 60 204 H84" fill="none" stroke="rgba(255,255,255,0.78)" stroke-width="10" stroke-linecap="round"/>
  <path d="M172 204 H196 A8 8 0 0 0 204 196 V172" fill="none" stroke="rgba(255,255,255,0.78)" stroke-width="10" stroke-linecap="round"/>

  <!-- Bot antenna -->
  <line x1="128" y1="68" x2="128" y2="86" stroke="#ffffff" stroke-width="9" stroke-linecap="round"/>
  <circle cx="128" cy="62" r="9" fill="#ffffff"/>

  <!-- Bot head / visor -->
  <rect x="66" y="88" width="124" height="86" rx="28" fill="#ffffff"/>
  <rect x="78" y="102" width="100" height="54" rx="18" fill="url(#visor)"/>

  <!-- Glowing bot eyes -->
  <rect x="98" y="118" width="16" height="22" rx="8" fill="${eyeColor}"/>
  <rect x="142" y="118" width="16" height="22" rx="8" fill="${eyeColor}"/>

  <!-- Status indicator -->
  ${badge}
</svg>`;
}

function packIco(pngBuffersWithSizes) {
  const count = pngBuffersWithSizes.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, buffer } of pngBuffersWithSizes) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffersWithSizes.map((x) => x.buffer)]);
}

async function generate() {
  const activeSvg = Buffer.from(buildBotSvg(false));
  const pausedSvg = Buffer.from(buildBotSvg(true));

  await sharp(activeSvg).resize(256, 256).png().toFile(path.join(assetsDir, 'icon.png'));
  await sharp(activeSvg).resize(32, 32).png().toFile(path.join(assetsDir, 'tray-active.png'));
  await sharp(pausedSvg).resize(32, 32).png().toFile(path.join(assetsDir, 'tray-paused.png'));

  const sizes = [16, 32, 48, 64, 128, 256];
  const pngs = [];
  for (const size of sizes) {
    const buffer = await sharp(activeSvg).resize(size, size).png().toBuffer();
    pngs.push({ size, buffer });
  }

  const icoBuffer = packIco(pngs);
  fs.writeFileSync(path.join(assetsDir, 'icon.ico'), icoBuffer);
  console.log('Generated SnapSave Bot icons in assets/');
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
