import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pngToIco from 'png-to-ico';

const ROOT = process.cwd();
const ICONS_DIR = path.join(ROOT, 'assets', 'icons');
const APPX_DIR = path.join(ICONS_DIR, 'appx');
const STORE_LISTING_DIR = path.join(ICONS_DIR, 'store-listing');
const SRC_ASSETS_DIR = path.join(ROOT, 'src', 'assets');

function resolveSourceLogo(): string {
  const argIdx = process.argv.indexOf('--source');
  if (argIdx !== -1 && process.argv[argIdx + 1]) {
    const candidate = path.resolve(process.argv[argIdx + 1]);
    if (fs.existsSync(candidate)) return candidate;
  }
  const repoSource = path.join(ICONS_DIR, 'yusr.png');
  if (!fs.existsSync(repoSource)) {
    throw new Error(`Missing source logo at ${repoSource}`);
  }
  return repoSource;
}

function buildPowerShellScript(srcPath: string): string {
  const esc = (p: string) => p.replace(/'/g, "''");

  return `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$srcPath = '${esc(srcPath)}'
$iconsDir = '${esc(ICONS_DIR)}'
$appxDir = '${esc(APPX_DIR)}'
$listingDir = '${esc(STORE_LISTING_DIR)}'

New-Item -ItemType Directory -Force -Path $iconsDir, $appxDir, $listingDir | Out-Null

$src = New-Object System.Drawing.Bitmap($srcPath)

# Detect tight bounding box of calligraphy ink
$minX = $src.Width; $minY = $src.Height; $maxX = 0; $maxY = 0
for ($y = 0; $y -lt $src.Height; $y++) {
  for ($x = 0; $x -lt $src.Width; $x++) {
    $p = $src.GetPixel($x, $y)
    if ($p.R -lt 240 -or $p.G -lt 240 -or $p.B -lt 240) {
      if ($x -lt $minX) { $minX = $x }
      if ($x -gt $maxX) { $maxX = $x }
      if ($y -lt $minY) { $minY = $y }
      if ($y -gt $maxY) { $maxY = $y }
    }
  }
}
$cropW = $maxX - $minX + 1
$cropH = $maxY - $minY + 1
Write-Output "Detected Yusr calligraphy bbox: \${minX},\${minY} (\${cropW}x\${cropH})"

# Pre-build pure white monochrome silhouette bitmap for BadgeLogo (Windows monochrome requirement)
$badgeSrc = New-Object System.Drawing.Bitmap($cropW, $cropH, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
for ($y = 0; $y -lt $cropH; $y++) {
  for ($x = 0; $x -lt $cropW; $x++) {
    $p = $src.GetPixel($minX + $x, $minY + $y)
    $lum = (0.299 * $p.R) + (0.587 * $p.G) + (0.114 * $p.B)
    $alpha = [Math]::Max(0, [Math]::Min(255, [int][Math]::Round((245 - $lum) * 1.15)))
    $badgeSrc.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($alpha, 255, 255, 255))
  }
}

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function Save-SquircleBadge([int]$size, [string]$outPath, [bool]$withBorder) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)

  $margin = [Math]::Max(1, [Math]::Round($size * 0.04))
  $rectSize = $size - ($margin * 2)
  $radius = [Math]::Max(2, [Math]::Round($size * 0.22))
  $path = New-RoundedRectPath $margin $margin $rectSize $rectSize $radius

  $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $g.FillPath($whiteBrush, $path)

  if ($withBorder -and $size -ge 24) {
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(42, 0, 0, 0), [Math]::Max(1, $size / 128))
    $g.DrawPath($pen, $path)
    $pen.Dispose()
  }

  $inner = $rectSize * 0.76
  $scale = [Math]::Min($inner / $cropW, $inner / $cropH)
  $drawW = $cropW * $scale
  $drawH = $cropH * $scale
  $drawX = ($size - $drawW) / 2
  $drawY = ($size - $drawH) / 2

  $g.DrawImage($src, (New-Object System.Drawing.RectangleF($drawX, $drawY, $drawW, $drawH)), (New-Object System.Drawing.RectangleF($minX, $minY, $cropW, $cropH)), [System.Drawing.GraphicsUnit]::Pixel)

  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $whiteBrush.Dispose(); $path.Dispose(); $g.Dispose(); $bmp.Dispose()
}

function Save-FullPlateTile([int]$w, [int]$h, [float]$fillRatioW, [float]$fillRatioH, [string]$outPath) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::White)

  $availW = $w * $fillRatioW
  $availH = $h * $fillRatioH
  $scale = [Math]::Min($availW / $cropW, $availH / $cropH)
  $drawW = $cropW * $scale
  $drawH = $cropH * $scale
  $drawX = ($w - $drawW) / 2
  $drawY = ($h - $drawH) / 2

  $g.DrawImage($src, (New-Object System.Drawing.RectangleF($drawX, $drawY, $drawW, $drawH)), (New-Object System.Drawing.RectangleF($minX, $minY, $cropW, $cropH)), [System.Drawing.GraphicsUnit]::Pixel)

  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

function Save-DarkCardVisual([int]$w, [int]$h, [float]$cardScale, [string]$outPath) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::FromArgb(255, 9, 9, 11))

  $cardSize = [Math]::Min($w, $h) * $cardScale
  $cardX = ($w - $cardSize) / 2
  $cardY = ($h - $cardSize) / 2
  $radius = $cardSize * 0.22
  $path = New-RoundedRectPath $cardX $cardY $cardSize $cardSize $radius

  $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $g.FillPath($whiteBrush, $path)

  $inner = $cardSize * 0.74
  $scale = [Math]::Min($inner / $cropW, $inner / $cropH)
  $drawW = $cropW * $scale
  $drawH = $cropH * $scale
  $drawX = ($w - $drawW) / 2
  $drawY = ($h - $drawH) / 2

  $g.DrawImage($src, (New-Object System.Drawing.RectangleF($drawX, $drawY, $drawW, $drawH)), (New-Object System.Drawing.RectangleF($minX, $minY, $cropW, $cropH)), [System.Drawing.GraphicsUnit]::Pixel)

  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $whiteBrush.Dispose(); $path.Dispose(); $g.Dispose(); $bmp.Dispose()
}

function Save-BadgeMonochrome([int]$size, [string]$outPath) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)

  $inner = $size * 0.82
  $scale = [Math]::Min($inner / $cropW, $inner / $cropH)
  $drawW = $cropW * $scale
  $drawH = $cropH * $scale
  $drawX = ($size - $drawW) / 2
  $drawY = ($size - $drawH) / 2

  $g.DrawImage($badgeSrc, (New-Object System.Drawing.RectangleF($drawX, $drawY, $drawW, $drawH)), (New-Object System.Drawing.RectangleF(0, 0, $cropW, $cropH)), [System.Drawing.GraphicsUnit]::Pixel)

  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

# 1. Standard Desktop & Tray PNGs
Save-SquircleBadge 256 (Join-Path $iconsDir "icon.png") $true
Save-SquircleBadge 48  (Join-Path $iconsDir "icon-48.tmp.png") $true
Save-SquircleBadge 32  (Join-Path $iconsDir "tray.png") $true
Save-SquircleBadge 16  (Join-Path $iconsDir "icon-16.tmp.png") $false

# 2. Clean Appx directory before regenerating scaled Store assets
Get-ChildItem $appxDir -Filter "*.png" | Remove-Item -Force

$scales = @(
  @{ s = 100; f = 1.00 },
  @{ s = 125; f = 1.25 },
  @{ s = 150; f = 1.50 },
  @{ s = 200; f = 2.00 },
  @{ s = 400; f = 4.00 }
)

foreach ($sc in $scales) {
  $tag = "scale-$($sc.s)"
  $f = $sc.f

  Save-FullPlateTile ([int][Math]::Ceiling(50 * $f))  ([int][Math]::Ceiling(50 * $f))  0.76 0.76 (Join-Path $appxDir "StoreLogo.$tag.png")
  Save-FullPlateTile ([int][Math]::Ceiling(44 * $f))  ([int][Math]::Ceiling(44 * $f))  0.76 0.76 (Join-Path $appxDir "Square44x44Logo.$tag.png")
  Save-FullPlateTile ([int][Math]::Ceiling(150 * $f)) ([int][Math]::Ceiling(150 * $f)) 0.70 0.70 (Join-Path $appxDir "Square150x150Logo.$tag.png")
  Save-FullPlateTile ([int][Math]::Ceiling(310 * $f)) ([int][Math]::Ceiling(150 * $f)) 0.62 0.64 (Join-Path $appxDir "Wide310x150Logo.$tag.png")
  Save-FullPlateTile ([int][Math]::Ceiling(71 * $f))  ([int][Math]::Ceiling(71 * $f))  0.74 0.74 (Join-Path $appxDir "SmallTile.$tag.png")
  Save-FullPlateTile ([int][Math]::Ceiling(310 * $f)) ([int][Math]::Ceiling(310 * $f)) 0.68 0.68 (Join-Path $appxDir "LargeTile.$tag.png")
  Save-DarkCardVisual ([int][Math]::Ceiling(620 * $f)) ([int][Math]::Ceiling(300 * $f)) 0.56 (Join-Path $appxDir "SplashScreen.$tag.png")
  Save-BadgeMonochrome ([int][Math]::Ceiling(24 * $f)) (Join-Path $appxDir "BadgeLogo.$tag.png")
}

# TargetSize & Unplated variants for Windows 10/11 Taskbar / Start / Alt+Tab
foreach ($ts in @(16, 24, 32, 48, 256)) {
  Save-FullPlateTile $ts $ts 0.78 0.78 (Join-Path $appxDir "Square44x44Logo.targetsize-$ts.png")
  Save-SquircleBadge $ts (Join-Path $appxDir "Square44x44Logo.altform-unplated_targetsize-$ts.png") $false
  Save-SquircleBadge $ts (Join-Path $appxDir "Square44x44Logo.altform-lightunplated_targetsize-$ts.png") $true
}

# 3. Partner Center Store Listing Visual Assets
Save-SquircleBadge 300 (Join-Path $listingDir "StoreListing-300x300.png") $true
Save-DarkCardVisual 1080 1080 0.58 (Join-Path $listingDir "StoreListing-1080x1080.png")
Save-DarkCardVisual 720 1080 0.58 (Join-Path $listingDir "StoreListing-720x1080.png")
Save-DarkCardVisual 1920 1080 0.44 (Join-Path $listingDir "StoreListing-1920x1080.png")

$badgeSrc.Dispose()
$src.Dispose()
Write-Output "Generated all desktop, APPX, and Store listing PNG assets."
`;
}

async function main(): Promise<void> {
  if (process.platform !== 'win32') {
    throw new Error('scripts/generate-store-assets.ts uses Windows System.Drawing and must run on Windows.');
  }

  const srcLogo = resolveSourceLogo();
  const tmpPs1 = path.join(os.tmpdir(), `yusr-store-assets-${Date.now()}.ps1`);
  fs.writeFileSync(tmpPs1, buildPowerShellScript(srcLogo), 'utf8');

  try {
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tmpPs1],
      { encoding: 'utf8' },
    );
    console.log(out.trim());
  } finally {
    if (fs.existsSync(tmpPs1)) fs.unlinkSync(tmpPs1);
  }

  const icon256 = path.join(ICONS_DIR, 'icon.png');
  const icon48 = path.join(ICONS_DIR, 'icon-48.tmp.png');
  const tray32 = path.join(ICONS_DIR, 'tray.png');
  const icon16 = path.join(ICONS_DIR, 'icon-16.tmp.png');

  const icoBuf = await pngToIco([
    fs.readFileSync(icon256),
    fs.readFileSync(icon48),
    fs.readFileSync(tray32),
    fs.readFileSync(icon16),
  ]);
  fs.writeFileSync(path.join(ICONS_DIR, 'icon.ico'), icoBuf);

  for (const tmp of [icon48, icon16]) {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }

  fs.mkdirSync(SRC_ASSETS_DIR, { recursive: true });
  fs.copyFileSync(icon256, path.join(SRC_ASSETS_DIR, 'yusr.png'));

  const appxFiles = fs.readdirSync(APPX_DIR).filter((f) => f.endsWith('.png'));
  const listingFiles = fs.readdirSync(STORE_LISTING_DIR).filter((f) => f.endsWith('.png'));
  console.log(
    `Updated icon.ico (${icoBuf.length} bytes), ${appxFiles.length} APPX scaled assets in assets/icons/appx, and ${listingFiles.length} Partner Center listing assets in assets/icons/store-listing.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
