# ─────────────────────────────────────────────────────────────
#  راه‌اندازی پروژه کمپینه روی ویندوز (PowerShell)
#
#  اجرا:  راست‌کلیک روی همین فایل → Run with PowerShell
#         یا داخل پوشهٔ پروژه:  powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
#
#  اگر پروژه را دانلود نکرده‌اید، اول این را بزنید:
#         git clone https://github.com/Hp2sasha/Campine.git
#         cd Campine
#         git checkout arena/ad1160dd-campine
# ─────────────────────────────────────────────────────────────

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "=== راه‌اندازی کمپینه ===" -ForegroundColor Cyan

# ۱) بررسی اینکه در پوشهٔ درست هستیم
if (-not (Test-Path "package.json")) {
    Write-Host "✖ این پوشه پروژهٔ کمپینه نیست (package.json پیدا نشد)." -ForegroundColor Red
    Write-Host "  مسیر فعلی: $PWD" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "  اول پروژه را بگیرید و وارد پوشه‌اش شوید:" -ForegroundColor Yellow
    Write-Host "     git clone https://github.com/Hp2sasha/Campine.git" -ForegroundColor White
    Write-Host "     cd Campine" -ForegroundColor White
    Write-Host "     git checkout arena/ad1160dd-campine" -ForegroundColor White
    exit 1
}

# ۲) بررسی Node
try {
    $nodeVersion = (node -v).TrimStart("v")
    $major = [int]($nodeVersion.Split(".")[0])
    Write-Host "• Node.js $nodeVersion" -ForegroundColor Green
    if ($major -lt 18) {
        Write-Host "✖ Node.js باید ۱۸.۱۷ یا بالاتر باشد. از https://nodejs.org دانلود کنید." -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "✖ Node.js نصب نیست. از https://nodejs.org نسخه LTS را نصب کنید." -ForegroundColor Red
    exit 1
}

# ۳) فایل تنظیمات
if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "✔ فایل .env ساخته شد" -ForegroundColor Green
} else {
    Write-Host "• .env از قبل وجود دارد" -ForegroundColor DarkGray
}

# ۴) نصب وابستگی‌ها
Write-Host ""
Write-Host "▸ npm install (چند دقیقه طول می‌کشد)…" -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "✖ نصب وابستگی‌ها شکست خورد." -ForegroundColor Red
    Write-Host "  اگر خطای دسترسی (EPERM) دیدید، مطمئن شوید در پوشهٔ پروژه هستید و PowerShell را" -ForegroundColor Yellow
    Write-Host "  به‌عنوان Administrator اجرا نکنید؛ پوشهٔ پروژه باید در مسیر کاربری باشد (مثل Documents)." -ForegroundColor Yellow
    exit 1
}

# ۵) آماده‌سازی دیتابیس و داده نمونه
Write-Host ""
Write-Host "▸ آماده‌سازی دیتابیس…" -ForegroundColor Cyan
npm run setup
if ($LASTEXITCODE -ne 0) {
    Write-Host "⚠ آماده‌سازی ناقص بود. اگر دیتابیس تازه است: npm run db:reset" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=== اجرا ===" -ForegroundColor Green
Write-Host "   npm run dev" -ForegroundColor White
Write-Host "   سپس در مرورگر: http://localhost:3000" -ForegroundColor White
Write-Host ""
