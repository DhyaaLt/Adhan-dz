# Adhan DZ — الأذان الجزائر

**تطبيق سطح مكتب** مجاني ومفتوح المصدر لنظام ويندوز (10/11) يوفر مواقيت الصلاة الدقيقة لجميع ولايات الجزائر الـ 58 (أكثر من 8,000 بلدية)، مع نوتش الأذان التفاعلي (Dynamic Island)، وتذكيرات الأذكار الصحيحة، وشريط العدّ التنازلي العائم — ويعمل **100% دون إنترنت**.

An offline-first Windows 10/11 desktop application for Algerian prayer times across all **58 wilayas** and 8,000+ communes, featuring a Dynamic-Island Adhan Notch overlay, authentic Adhkar/Dua reminders, and an optional Floating Countdown Notch.

> **المطوّر / Developer:** ضياء لطرش — Diaa Latrach
> **رخصة / License:** MIT
> **GitHub:** https://github.com/diaa-latrach/adhan-dz

---

## المميزات الرئيسية / Key Features

- **حساب محلي دقيق 100% دون إنترنت**: مكتبة `adhan` بإعدادات وزارة الشؤون الدينية (فجر 18°، عشاء 17°، توقيت `Africa/Algiers UTC+1`).
- **8,167 مدينة وبلدية في 58 ولاية**: بحث فوري بالعربية واللاتينية، مع دعم الولايات الـ 10 الجديدة.
- **نوتش الأذان (Adhan Notch)**: نافذة شفافة أعلى الشاشة، صوت أذان حقيقي، أزرار إيقاف/كتم، دعاء ما بعد الأذان، عدّ تنازلي للإقامة.
- **الأذكار والأدعية الصحيحة**: محتوى موثق من القرآن وحصن المسلم والصحيحين.
- **الشريط العائم**: عدّ تنازلي مستمر قابل للسحب، يتحول للعنبر/ينبض قرب الصلاة.
- **التحديث التلقائي**: فحص هادئ 30 ثانية بعد التشغيل وكل 12 ساعة، مع إشعار RTL أنيق وشريط تقدم.

---

## التشغيل والتطوير / Development & Build

### المتطلبات / Prerequisites

- Node.js 20+ (tested on Node 24)
- Windows 10/11 x64

### أوامر التطوير / Dev Commands

```bash
# Install dependencies
npm install

# Run in development mode (Vite + TypeScript + Electron)
npm run dev

# Typecheck
npm run typecheck

# Run unit tests
npm test

# Build (renderer + electron)
npm run build

# Build Windows installer + portable EXE → release/
npm run dist
```

---

## النشر والإصدار / Release & Auto-Update

> **متطلب:** رمز وصول GitHub (`GH_TOKEN`) له صلاحية `repo` → `contents:write`.

### إعداد GitHub (مرة واحدة)

1. افتح [github.com/settings/tokens](https://github.com/settings/tokens) وأنشئ **Personal Access Token** بصلاحية `repo`.
2. أضفه متغيرًا في بيئة العمل:
   ```powershell
   $env:GH_TOKEN = "ghp_xxxxxxxxxxxx"
   ```
3. في [`electron-builder.yml`](electron-builder.yml)، تأكد من تعيين `owner` و`repo` بشكل صحيح (**ضع اسم حسابك على GitHub**).
4. كذلك في [`src/shared/constants.ts`](src/shared/constants.ts) — `GITHUB_OWNER` و `GITHUB_REPO`.

### خطوات الإصدار / Release Steps

```bash
# 1. Update version in package.json (e.g. 1.1.0)
npm version minor --no-git-tag-version   # or patch / major

# 2. Update CHANGELOG.md with release notes

# 3. Build + publish to GitHub Releases
npm run release   # requires GH_TOKEN in env
```

هذا الأمر يبني الإصدار وينشر ملفات `latest.yml` والمثبّت على **GitHub Releases**، ويقوم `electron-updater` بالتحقق منها تلقائياً لدى المستخدمين.

---

## الافتراضات والإعدادات / Sensible Defaults

| Setting | Default | Note |
|---|---|---|
| Calculation Method | Algeria (18°/17°) | وزارة الشؤون الدينية والأوقاف |
| Timezone | `Africa/Algiers` (UTC+1, no DST) | Fixed, independent of host OS |
| Floating Countdown | OFF | Enable in Settings > Notches |
| Auto-update | ON | 30s after launch, then every 12h |
| IP Geolocation | Opt-in only | Offline fallback to Algiers |

---

## المساهمة / Contributing

Pull requests welcome. See [CREDITS.md](CREDITS.md) for asset licenses.

---

## الرخصة / License

MIT © 2026 ضياء لطرش (Diaa Latrach) — see [LICENSE](LICENSE).
