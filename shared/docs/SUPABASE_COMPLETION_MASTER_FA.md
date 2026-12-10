# Mafia Royale | سند جامع تکمیل Supabase و واگذاری اجرایی به Bolt

**نسخه:** 1.0  
**تاریخ:** 2026-12-10  
**مخزن هدف:** `korsakhi-web/mafia-royale-shared`  
**شاخه کاری گزارش‌شده در Bolt:** `task-supabase-nakama-auth`  
**وضعیت سند:** ممیزی تلفیقی + قرارداد اجرایی + معیار پذیرش  
**وضعیت پیاده‌سازی کل:** `PARTIALLY IMPLEMENTED / NOT COMPLETE`  
**محیط هدف این کار:** فقط شاخه کاری و Stage ایزوله؛ Production خارج از محدوده است.

---

## 0. دستور استفاده از این سند

این سند مرجع واحد Task برای عامل اجرایی است. ابتدا باید بخش‌های 1 تا 7 خوانده شوند؛ سپس اجرای بخش 8 و آزمون‌های بخش 9 انجام شود. در پایان، گزارش نهایی باید در همین فایل یا نسخه به‌روزشده آن ثبت شود تا کاربر یک سند جامع داشته باشد.

این سند **گزارش تکمیل سرویس میزبانی‌شده نیست**. وجود فایل SQL یا Edge Function در GitHub، به معنی اجرای Migration، پیکربندی Secret یا Deploy شدن Function در Supabase نیست.

### وضعیت دسترسی ChatGPT در زمان تهیه سند

- ساختار مخزن از خروجی read-only خود Bolt تأیید شد.
- کاربر تأیید کرد شاخه `task-supabase-nakama-auth` ساخته و فعال شده است.
- در این گفت‌وگو ابزار مستقیم خواندن/نوشتن GitHub یا کنترل مرورگر Bolt در دسترس نبود؛ بنابراین ChatGPT نتوانست خودش Commit، Push، ویرایش مخزن یا Deploy انجام دهد.
- Candidate یکپارچه قبلی از Library بازیابی و در یک مسیر موقت بررسی شد؛ این Candidate همان شاخه فعال GitHub نیست.
- هیچ Migration روی Supabase میزبانی‌شده اجرا نشده، هیچ Edge Function روی Supabase Deploy نشده و هیچ Secret واقعی تغییر نکرده است.

**عامل اجرایی:** Bolt.new در شاخه کاری بالا.  
**بازبین مستقل:** ChatGPT پس از دریافت Diff، خروجی تست و گزارش Bolt.  
**قانون:** ادعای انجام کار، تست موفق یا Deploy بدون مدرک ممنوع است.

---

## 1. وضعیت واقعی مخزن و ساختار

### 1.1. مخزن

- مالک: `korsakhi-web`
- نام: `mafia-royale-shared`
- نشانی: https://github.com/korsakhi-web/mafia-royale-shared
- مخزن از نوع Public گزارش شده است.
- در پنل GitHub داخل Bolt، مخزن با گزینه Sync to GitHub نمایش داده شد.
- شاخه فعال فعلی طبق گزارش کاربر: `task-supabase-nakama-auth`، ساخته‌شده از `main`.
- SHA مبنا و وضعیت دقیق Git در این محیط مستقل از Bolt تأیید نشده‌اند؛ عامل اجرایی باید در صورت دسترسی Git، `HEAD`، `git status` و remote را ثبت کند. اگر Git CLI در محیط Bolt مسدود است، این فیلدها را `NOT VERIFIABLE` ثبت کند و از ساخت SHA یا ادعای clean بودن خودداری کند.

### 1.2. ساختار تأییدشده توسط بررسی read-only در Bolt

```text
.github/
agent_workspace/
flutter/
nakama/
shared/
supabase/
```

اجزای مشاهده‌شده:

```text
supabase/
  config.toml
  functions/
    delete-account/index.ts
    device-challenge/index.ts
    register-account/index.ts
  migrations/
    202612040001_auth_foundation.sql
    202612040002_device_identity_protocol.sql
    202612040003_registration_recovery_hardening.sql
```

در خروجی read-only آن نوبت، `nakama-session` در فهرست Functionهای ریشه مشاهده نشد. Candidate قدیمی یکپارچه‌سازی آن را دارد، اما این موضوع به معنی حضور آن در شاخه GitHub فعلی نیست. عامل باید فایل‌ها را در شاخه فعال دوباره بررسی کند.

### 1.3. فایل‌های مرتبط خارج از پوشه Supabase

```text
flutter/lib/main.dart
flutter/lib/core/app_services.dart
flutter/lib/services/auth/auth_controller.dart
flutter/lib/services/auth/auth_provider.dart
flutter/lib/services/auth/supabase_auth_provider.dart
flutter/lib/services/auth/secure_supabase_local_storage.dart
flutter/lib/services/device_install_identity.dart
flutter/lib/services/nakama/nakama_auth_bridge.dart
flutter/lib/services/nakama_service.dart
nakama/src/index.ts
nakama/src/index.probe.ts
shared/docs/SUPABASE_IMPLEMENTATION.md
shared/docs/AUTH_IMPLEMENTATION_STATUS.md
shared/docs/DEVICE_IDENTITY_IMPLEMENTATION_README.md
shared/docs/DEVICE_IDENTITY_V2_AUDIT_REPORT.md
shared/docs/DEPLOYMENT_CHECKLIST.md
shared/PROJECT_NOTES.md
```

فهرست نهایی فایل‌ها باید از خود شاخه فعال استخراج شود، نه از این فهرست مرجع به‌تنهایی.

---

## 2. قرارداد محصول و مرز معماری

### 2.1. مالکیت مسئولیت‌ها

- **Supabase Auth:** مرجع هویت اصلی حساب کاربر.
- **Supabase Postgres:** پروفایل، یکتایی نام کاربری، مالکیت ثبت‌نام دستگاه، challenge، idempotency، rate limit و وضعیت پایدار حذف حساب.
- **Supabase Edge Functions:** ثبت‌نام کنترل‌شده، صدور challenge، ورود username/password از مسیر امن، تحویل Assertion کوتاه‌عمر Nakama، حذف هماهنگ حساب و کارهای سروری.
- **Nakama:** حساب و نشست بازی، RPC، اتاق‌ها، Match و WebSocket؛ هویت بازی فقط پس از اعتبارسنجی سروری Supabase ساخته/بازیابی می‌شود.
- **Flutter:** فقط UI و فراخوانی API/SDKها؛ هیچ Secret سروری، منطق نهایی مجوز یا منبع حقیقت موجودی/هویت در کلاینت قرار نمی‌گیرد.

### 2.2. مشخصات جاری محصول که باید در پیاده‌سازی رعایت شود

1. ورود اصلی با **نام کاربری و رمز عبور** است.
2. ایمیل برای بازیابی حساب/رمز، اختیاری است؛ نبود ایمیل نباید باعث نمایش آن به‌عنوان ایمیل تأییدشده شود.
3. نام کاربری یکتا است و باید با مقایسه case-normalized در دیتابیس یکتا شود.
4. نام نمایشی می‌تواند تکراری باشد.
5. رمز عبور حداقل ۸ کاراکتر و شامل حداقل یک حرف انگلیسی و حداقل یک رقم باشد.
6. حساب مهمان وجود ندارد.
7. محدودیت یک‌بار ثبت‌نام برای شناسه نصب/دستگاه فقط هنگام **ثبت‌نام جدید** اعمال می‌شود؛ ورود عادی از دستگاه دیگر نباید به‌اشتباه به‌عنوان ثبت‌نام دوم مسدود شود.
8. ایمیل در زمان ثبت‌نام اجباری نیست و اجباری‌کردن تأیید ایمیل بدون تصمیم تازه ممنوع است.
9. اگر ایمیل بازیابی ثبت شود، پیش از استفاده برای بازیابی باید مالکیت آن با روند تأیید امن اثبات شود.
10. اطلاعات محرمانه و توکن‌ها در Log، crash report، `AuthSession` عمومی یا Storage موازی قرار نمی‌گیرند.

### 2.3. محدودیت فنی مهم Supabase Auth

Password-based Auth بومی Supabase، شناسه ورود را بر پایه Email یا Phone می‌گیرد؛ username خام یک شناسه ورود بومی نیست. بنابراین نیاز محصول بالا با `signInWithPassword(username, password)` به‌صورت مستقیم برآورده نمی‌شود.

عامل اجرایی باید این ناسازگاری را با یک طرح امن سمت‌سرور حل کند:

- نگاشت username به شناسه Auth فقط در Edge Function / سرور انجام شود.
- ایمیل Auth یا شناسه داخلی هرگز در پاسخ به کلاینت بازگردانده نشود.
- پاسخ خطای نام کاربری ناموجود و رمز اشتباه از نظر متن/کد/رفتار تا حد ممکن یکسان باشد تا User Enumeration ایجاد نشود.
- Login endpoint باید rate-limit مستقل بر اساس شناسه HMACشده و سیگنال‌های abuse داشته باشد.
- اگر برای حساب فاقد ایمیل بازیابی به شناسه Auth داخلی نیاز است، دامنه یا روش alias باید از تنظیمات صریح و مستند استفاده کند؛ دامنه ساختگی یا مقدار hard-coded اختراع نشود.
- اگر طراحی امن و قابل‌آزمون بدون تصمیم/تنظیم خارجی ممکن نیست، این بخش را `BLOCKED` ثبت کن و گزینهٔ دقیق، اثر امنیتی و حداقل ورودی لازم را گزارش بده؛ قرارداد را خودسرانه به email-first تغییر نده.

مستند مرجع رسمی Supabase درباره Password Auth: https://supabase.com/docs/guides/auth/passwords

---

## 3. ممیزی سه Migration موجود

**اصل غیرقابل‌مذاکره:** Migrationهای 001/002/003 در شاخه فعلی حفظ شوند. هیچ Candidate قدیمی حق ندارد آن‌ها را جایگزین یا با Schema متفاوت دوباره تعریف کند.

### 3.1. `202612040001_auth_foundation.sql`

وظایف اصلی:

- ساخت `profiles` با FK به `auth.users(id)`.
- نام کاربری یکتا با قید دیتابیس و نام نمایشی غیر یکتا.
- شخصیت/Avatar با allowlist.
- کد Referral با Sequence.
- جدول `registered_devices` با Hash شناسه نصب و FK به Auth User.
- جدول‌های `registration_attempts` و `registration_rate_limits`.
- RLS و Grants محدود؛ مالکیت دستگاه و جداول ثبت‌نام برای کلاینت قابل نوشتن نیستند.
- RPCهای ثبت‌نام اتمیک و server-only.
- جدول `project_heartbeat` با marker ثابت و read-only.

### 3.2. `202612040002_device_identity_protocol.sql`

وظایف اصلی:

- جدول `device_registration_challenges`.
- ذخیره hash nonce، hash شناسه دستگاه، platform و public key.
- زمان انقضا و single-use از طریق `consumed_at`.
- RPC رزرو ثبت‌نام مشروط به challenge معتبر و یک‌بارمصرف.
- RPCهای تکمیل و بازیابی Auth User.
- RLS و دسترسی service-role-only.

### 3.3. `202612040003_registration_recovery_hardening.sql`

وظایف اصلی:

- Lease token hash و Lease expiry.
- Fencing generation برای جلوگیری از تکمیل درخواست قدیمی پس از گرفتن Lease جدید.
- Rate limit اتمیک و claim یکپارچه.
- قفل‌گذاری با ترتیب قطعی برای جلوگیری از race/deadlock.
- مسیرهای reconcile برای Auth User ساخته‌شده با ACK نامشخص.
- بستن RPCهای قدیمی بدون Lease؛ فقط overloadهای سخت‌سازی‌شده برای service role مجاز هستند.

**هشدار قطعی:** Edge Function ثبت‌نام باید با overloadهای جدید Migration 003 کار کند. استفاده از `reserve_registration`، `set_registration_auth_user`، `complete_registration` یا `cancel_registration_attempt` قدیمی و بدون Lease ممنوع است.

### 3.4. ناسازگاری Candidate قدیمی

Integration Candidate قدیمی، Migration `202612050001_nakama_identity_and_deletion_saga.sql` و فایل‌های جدیدی داشت، اما نسخهٔ بعدی Workcopy در یادداشت پروژه، Migration سخت‌سازی‌شدهٔ `202612050002_nakama_identity_deletion_saga_hardening.sql` را ثبت کرده است. SHA-256 ثبت‌شده برای آن Migration در گزارش قبلی:

`91264d3dc64fdbe0a99c431530ee3711d50b2c5c6c52e79e1eb2d46139b8d70f`

این سورس دقیق در Candidate V1 بازیابی‌شده موجود نبود. بنابراین:

- Candidate `005001` را بدون تطبیق وارد شاخه نکن.
- Migration جدید باید additive باشد و Schema چالش، lease و rate-limit موجود را بازتعریف نکند.
- ابتدا کل مخزن/Library و شاخه فعال را برای نسخه دقیق `005002` و تست‌های همراه جست‌وجو کن.
- اگر سورس معتبر آن پیدا نشد، Migration جدیدی با شماره یکتا بر اساس آخرین Migration واقعی شاخه طراحی کن؛ شماره را حدس نزن و با Migration اعمال‌شده تعارض نساز.
- طراحی باید اصلاحات قفل مشترک mapping/deletion، تکمیل فقط رزرو mapping موجود، immutable بودن Nakama ID، و مسدودسازی هویت دارای سابقه حذف را پوشش دهد.

---

## 4. ممیزی Edge Functions و کارهای لازم

### 4.1. `device-challenge`

**رفتار مورد انتظار:**

1. ورودی POST محدود و schema-validated باشد.
2. platform فقط Android/iOS مورد پشتیبانی باشد.
3. شناسه نصب مطابق قرارداد Native همان شاخه اعتبارسنجی شود؛ در Snapshot فعلی Android شناسه 16-hex و iOS UUID است. هر تغییری به 64-hex باید هماهنگ و هم‌زمان در Native، Edge، SQL و تست‌ها انجام شود.
4. Public key خام P-256 با طول/قالب دقیق بررسی شود.
5. HMAC از شناسه نصب با Secret سروری تولید شود؛ شناسه خام در DB و Log ذخیره نشود.
6. nonce رمزنگارانه تصادفی حداقل 32 بایت، TTL کوتاه (در Candidate برابر 120 ثانیه) و single-use باشد.
7. rate limit روی صدور challenge اعمال شود.
8. challenge فقط از طریق RPC/جدول امن و با RLS server-only ثبت شود.
9. خطاها generic باشند و داده حساس در Log نیاید.

**نکته:** `verify_jwt = false` برای Function پیش از ثبت‌نام قابل‌قبول است، چون کاربر هنوز نشست Auth ندارد؛ اما به معنی بی‌نیازی از کنترل abuse، rate-limit یا challenge verification نیست.

### 4.2. `register-account`

**رفتار مورد انتظار:**

- اعتبارسنجی username/password/display name/character و دستگاه در سمت سرور.
- بررسی امضای P-256 روی canonical payload با challenge فعال؛ challenge یک‌بار مصرف باشد.
- استفاده از `DEVICE_HASH_SECRET` و `IDEMPOTENCY_HMAC_SECRET` مستقل.
- ثبت رزرو با Lease و fencing generation از Migration 003.
- مصرف Rate Limit از RPC اتمیک جدید؛ نه اجرای دو RPC جدا و قابل race.
- عملیات Auth User/Profile/Device باید idempotent و قابل reconcile باشد.
- اگر ACK ایجاد Auth User یا تکمیل DB نامعلوم است، Auth User را کورکورانه حذف نکن؛ ابتدا وضعیت را read-back و reconcile کن.
- نام کاربری باید یکتا و case-normalized باشد.
- ایمیل بازیابی optional و private باشد؛ اگر وارد شده، تا قبل از تأیید مالکیت verified تلقی نشود.
- هرگز ایمیل یا Auth ID محرمانه را در پاسخ ثبت‌نام افشا نکن.
- حذف `email_confirm: true` یا نگه‌داشتن آن باید با Auth design نهایی سازگار شود. `email_confirm: true` مالکیت یک ایمیل واقعی را ثابت نمی‌کند؛ اگر ایمیل واقعی Optional است، آن را verified معرفی نکن.
- خطاهای enumeration-sensitive یکسان‌سازی شوند.

**ممنوع:** جایگزینی تابع فعلی با Candidate قدیمی که RPCهای بدون Lease یا rate-limit جداگانه را صدا می‌زند.

### 4.3. `username-sign-in` یا مسیر معادل

این قابلیت در فهرست فعلی Functionهای ریشه مشاهده نشده و باید بررسی/طراحی شود.

معیارها:

- پذیرش username/password؛
- resolve شناسه داخلی Auth فقط server-side؛
- عدم بازگرداندن Auth email یا شناسه داخلی به کلاینت؛
- استفاده از Supabase Auth برای اعتبارسنجی رمز عبور، نه ذخیره Hash رمز در جدول دلخواه؛
- عدم ثبت password، token یا شناسه Auth در Log؛
- پاسخ generic برای نام کاربری ناموجود/رمز نادرست؛
- rate-limit، محدودیت اندازه body، روش HTTP، CORS و timeout؛
- صدور Access/Refresh معتبر Supabase به Flutter و حفظ SDK-managed secure session؛
- تست race و user enumeration.

اگر برای حساب‌های بدون ایمیل بازیابی از Auth alias استفاده می‌شود، alias domain باید configurable و مقدار آن در هیچ منبع عمومی یا Flutter hard-code نشود. ثبت‌نام، ورود، افزودن/تأیید ایمیل بازیابی، بازیابی رمز و حذف حساب باید با همین قرارداد سازگار باشند.

### 4.4. `nakama-session` (نیازمند ایجاد/تطبیق در مخزن)

Candidate V1 این Function را به‌صورت POST با JWT verification و Supabase `auth.getUser()` پیاده کرده بود. قرارداد هدف:

1. `verify_jwt = true` در config و بررسی مجدد هویت واقعی از Supabase Auth.
2. `user_id` ارسالی کلاینت هرگز مبنای هویت قرار نگیرد.
3. وضعیت deletion/identity-blocked با RPC قابل‌اعتماد و fail-closed بررسی شود.
4. ماژول bridge دقیق Nakama از طریق Probe بررسی شود؛ اگر Probe در دسترس نیست/نسخه نمی‌خواند، هیچ assertion صادر نشود.
5. Assertion HMAC کوتاه‌عمر (حداکثر چند دقیقه، Candidate فعلی 2 دقیقه) با nonce تصادفی و payload canonical صادر شود.
6. HMAC Secret فقط در Edge Secrets و Nakama Runtime environment باشد.
7. raw Supabase JWT به‌عنوان Nakama Custom ID ارسال نشود.
8. Assertion نباید در Log، DB یا storage بلندمدت ذخیره شود.
9. Replay protection با Nonce و TTL در دیتابیس/Runtime به‌صورت اتمیک باشد؛ صرف داشتن nonce در متن HMAC به‌تنهایی replay را منع نمی‌کند.
10. پاسخ فقط شامل assertion کوتاه‌عمر باشد؛ خود Nakama Session باید توسط Nakama صادر شود.

### 4.5. `delete-account`

کد فعلی موجود در Snapshot باید با Saga durable جایگزین/تکمیل شود؛ حذف مستقیم Supabase Auth به‌تنهایی برای معماری آنلاین کافی نیست.

ترتیب الزامی:

1. گرفتن Supabase user فقط از JWT معتبر caller.
2. شروع یا بازیابی Operation با شناسه ثابت و idempotent.
3. قفل هم‌زمانی مشترک با Login/Mapping و تغییر وضعیت به `deletion_pending`.
4. منع ورود تازه و منع ساخت یا تکمیل Mapping در زمان حذف.
5. گرفتن Nakama ID فقط از Mapping معتبر سمت سرور؛ هرگز از Body کلاینت.
6. اگر mapping در حال رزرو است، حذف باید retryable و fail-closed شود.
7. اگر حساب‌های قدیمی Nakama بدون mapping وجود دارند، نبود mapping به‌تنهایی اثبات نبود حساب Nakama نیست. پیش از فعال‌سازی Saga، Inventory و backfill معتبر لازم است یا مسیر بدون mapping باید fail-closed شود.
8. ابطال نشست‌های Nakama و حذف/غیرفعال‌سازی حساب Nakama از مسیر مجاز سرور.
9. ذخیره مرحله هر Saga و retry با همان operation ID.
10. حذف Supabase Auth فقط پس از تأیید حذف/ابطال Nakama.
11. trigger دیتابیس تکمیل Saga را پس از Auth deletion ثبت کند.
12. آزاد شدن مالکیت دستگاه فقط بعد از حذف موفق Auth؛ هیچ آزادسازی زودهنگام مجاز نیست.
13. Crash window، ACK lost، timeout، duplicate request و manual review باید تست شوند.

### 4.6. CORS و HTTP hardening

در Candidate بررسی‌شده، CORS برای Functionها `Access-Control-Allow-Origin: *` بود. این باید بازبینی شود:

- برای Web، allowlist دقیق Originهای مجاز؛
- برای native app، نبود Origin را به‌تنهایی نشانه احراز هویت تلقی نکن؛
- OPTIONS، Headers و Methods فقط به حد لازم؛
- CORS هرگز جایگزین JWT، HMAC، RLS یا rate-limit نیست؛
- body-size limit، JSON schema validation، timeout و error sanitization؛
- عدم بازگرداندن exception خام یا stack trace به کاربر.

---

## 5. Migration افزایشی هویت Nakama و حذف حساب

Migration افزایشی نهایی باید حداقل موارد زیر را با schema فعلی هماهنگ کند:

- `nakama_identity_links` با Supabase UUID به‌عنوان کلید پایدار و Nakama ID یکتا.
- وضعیت رزرو Mapping پیش از ایجاد Nakama Session؛ `NULL` به معنی در حال انتظار است، نه نبود حساب.
- immutable بودن Mapping غیر NULL؛ جایگزینی Nakama ID متفاوت ممنوع.
- قفل تراکنشی مشترک بین ساخت/تکمیل Mapping و آغاز حذف.
- `account_deletion_operations` با operation ID، user ID، Nakama ID، status، stage، retry_count، last_error_code و timestamps.
- قید unique برای فقط یک عملیات فعال برای هر کاربر.
- RPC محدود برای شروع حذف، تغییر مرحله، status lookup، تکمیل Mapping رزروشده و بررسی blocked state.
- `nakama_auth_nonces` یا معادل پایدار برای جلوگیری از Replay Assertion/Permit.
- RLS روشن روی تمام جداول حساس و عدم اعطای SELECT/INSERT/UPDATE/DELETE مستقیم به `anon` و `authenticated`.
- اجرای RPCهای حساس فقط برای نقش سرور/Service Role؛ Grant/Revokes صریح و تست شده.
- توابع `SECURITY DEFINER` با `search_path = ''` و استفاده از نام کامل schema/function/object.
- trigger تکمیل Saga پس از حذف Auth User.
- عدم ساخت مجدد جدول `device_registration_challenges` یا تعریف RPCهای قدیمی Migration 001/002/003.
- تست قفل رقابتی با دو transaction واقعی PostgreSQL، نه صرفاً unit test مدل.

**توجه نسخه:** در Project Notes قبلی، نسخه‌ای از Migration سخت‌سازی‌شده با نام `202612050002_nakama_identity_deletion_saga_hardening.sql` و SHA-256 ثبت شده است، و در Workcopy جداگانه تست PostgreSQL/SQL گزارش شده؛ اما فایل دقیق آن در Integration Candidate V1 بازیابی‌شده وجود نداشت. ابتدا فایل دقیق و آخرین SHA را جست‌وجو و با branch فعلی تطبیق بده. گزارش تاریخی را معادل وجود کد در مخزن فرض نکن.

---

## 6. Secrets و پیکربندی Stage

### 6.1. متغیرها/Secretهای مورد نیاز برای بررسی

مقادیر واقعی هرگز در این سند، چت، خروجی ترمینال یا فایل Flutter ذخیره نشوند. فقط نام‌ها و محل نگهداری ثبت شوند.

| نام | محل مورد انتظار | توضیح |
|---|---|---|
| `SUPABASE_URL` | Edge Function default/env و Flutter compile-time URL | آدرس پروژه Stage؛ در گزارش قبلی URL با ref `higdsxppqyhgpaaicnad` دیده شده، اما فعال‌بودن آن باید از Dashboard تأیید شود. |
| `SUPABASE_ANON_KEY` یا Publishable Key معادل | Flutter و Edge Function user client | کلید عمومی API؛ با Service Role اشتباه نشود. |
| `SUPABASE_SERVICE_ROLE_KEY` یا Secret Key سروری مورد استفاده پروژه | فقط Edge Function server-side | دورزننده RLS؛ هرگز Flutter، Git، log یا GitHub Actions غیرضروری. |
| `DEVICE_HASH_SECRET` | Supabase Edge Function secrets | HMAC شناسه نصب؛ مستقل و تصادفی. |
| `IDEMPOTENCY_HMAC_SECRET` | Supabase Edge Function secrets | HMAC idempotency/lease/fingerprint؛ مستقل از Device Hash. |
| `NAKAMA_HTTP_URL` | Supabase Edge Function secrets | آدرس HTTPS قابل دسترس از Edge Runtime؛ IP خصوصی LAN معتبر نیست. |
| `NAKAMA_SERVER_KEY` | Supabase Edge Function server-side | کلید ارتباط سرور به سرور؛ هرگز Flutter. |
| `NAKAMA_RUNTIME_HTTP_KEY` | Supabase Edge Function server-side | کلید Probe / Runtime HTTP RPC؛ با `NAKAMA_SERVER_KEY` یکی نیست. |
| `NAKAMA_AUTH_HMAC_SECRET` | Supabase Edge secrets و Nakama Runtime env | Secret مشترک مستقل برای Assertion/Permit؛ طول/Entropy مناسب و Rotation plan. |
| `AUTH_ALIAS_DOMAIN` (فقط اگر username-auth معماری alias را نیازمند تشخیص داد) | Server-side config فقط | مقدار باید با مالک پروژه و DNS/سیاست Auth سازگار باشد؛ مقدار حدسی یا hard-coded ممنوع. |

Supabase اکنون در اسناد رسمی، Secret Keys را از Publishable Keys جدا می‌کند و کلیدهای قدیمی `anon`/`service_role` را نیز به‌عنوان Legacy معرفی می‌کند. عامل باید با ساختار واقعی پروژه Stage و Supabase SDK قفل‌شده تطبیق دهد و نام متغیر موجود را بدون نیاز تغییر ندهد.

### 6.2. تنظیماتی که باید از Dashboard/Stage تأیید شوند

- احراز هویت حساب مالک، MFA و دسترسی حداقلی.
- وجود پروژه Stage و تطبیق دقیق Project Ref با `supabase/config.toml`.
- Authentication providers و سیاست Password.
- Email/Recovery templates و Redirect URLs.
- Android App Links / iOS Universal Links یا Deep Links ثبت‌شده برای Password Recovery.
- CORS و Allowed Origins.
- Rate limits و CAPTCHA/anti-abuse برای endpointهای عمومی.
- SMTP/email provider و تأیید مالکیت ایمیل بازیابی.
- SSL/TLS و مسیر شبکه از Edge Runtime به Nakama.
- Secret presence فقط به شکل Boolean/نام Secret؛ هیچ مقدار secret خوانده/چاپ/کپی نشود.

**هیچ‌کدام از Dashboard Settings یا Secretها در این Task تغییر نکنند.** در پایان فقط فهرست موارد نیازمند تنظیم و دستورالعمل امن ثبت شود. تغییر واقعی فقط با مجوز جداگانه.

---

## 7. Flutter/Nakama اتصال مورد نیاز برای کامل‌شدن Supabase

### 7.1. Flutter

- Supabase SDK و secure persistence باید lifecycle واقعی داشته باشند.
- Supabase raw token فقط در حافظه SDK/secure storage مدیریت‌شدهٔ SDK باشد؛ به `AuthSession` متادیتا اضافه نشود.
- `AuthSession` عمومی فقط `userId` و expiryهای غیرمحرمانه را نگه دارد.
- AuthController باید register/login/restore/refresh/logout/account switch را با generation/serialization کنترل کند.
- `NakamaAuthBridge` فعلی abstract است؛ concrete adapter و `NakamaSessionCoordinator` باید به AppServices متصل شوند.
- پاسخ Assertion از `nakama-session` از طریق `authenticateCustom` به Nakama ارسال شود؛ Supabase JWT به عنوان Nakama ID یا Custom ID استفاده نشود.
- Nakama Access/Refresh Token در OS secure storage ذخیره شود، schema/expiry آن validate شود و lifecycle آن جدا از Supabase باشد.
- Socket و Online RPC فقط بعد از Nakama Session معتبر اجازه اجرا داشته باشند.
- Logout باید Socket و Nakama session را ببندد و Supabase logout را هم کامل کند.
- حذف حساب باید اول آنلاین‌بودن کاربر را fail-closed کند و تا تکمیل Saga قابل بازیابی باشد.

### 7.2. Nakama

- Runtime Hookهای `registerBeforeAuthenticateCustom` و `registerAfterAuthenticateCustom` باید در `InitModule` سورس اصلی ثبت شوند.
- Runtime target پروژه `Nakama 3.37.0` و declaration نصب‌شده‌ای که قبلاً دیده شد `nakama-runtime 1.44.1` بود؛ Package project به `v1.44.2` اشاره می‌کند. Build نهایی باید با Runtime typings دقیق نسخه هدف انجام شود.
- Assertion HMAC باید در زمان معتبر بودن، با UUID معتبر Supabase، Nonce، expiry و signature بررسی شود.
- Signature compare constant-time باشد.
- assertion replay در DB/RPC امن و اتمیک رد شود.
- status account deletion/blocked از Supabase در BeforeAuthenticate fail-closed بررسی شود.
- Mapping در BeforeAuthenticate رزرو شود؛ پس از صدور Session، AfterAuthenticate فقط همان رزرو را تکمیل کند.
- خطای Post-auth mapping نباید سیستم را به این نتیجه برساند که Nakama account وجود ندارد.
- Probe و deletion RPC فقط با Runtime HTTP Key/Server credentials مناسب و محدودشده قابل فراخوانی باشند.
- هیچ کلید Console، Runtime، session-encryption یا DB در Flutter قرار نگیرد.

---

## 8. دستور اجرایی کامل برای Bolt.new

> این بخش را به‌عنوان Task اصلی در گفت‌وگوی Bolt اجرا کن. Bolt باید از شاخه فعال `task-supabase-nakama-auth` استفاده کند و هیچ branch دیگری نسازد.

### TASK ID: `MR-SUPABASE-COMPLETION-20261210`

**نقش:** تو Code Owner اول هستی. مخزن هدف `korsakhi-web/mafia-royale-shared` است. همین شاخه کاری فعال `task-supabase-nakama-auth` را ادامه بده.

#### 8.1. Gate صفر: اثبات Baseline

پیش از ویرایش:

1. repo/owner/branch/HEAD/remote/worktree status را از Git panel یا CLI ثبت کن.
2. اگر Git CLI در محیط Bolt مسدود است، صریحاً `NOT VERIFIABLE` بنویس؛ SHA نساز.
3. تمام فایل‌های `supabase/`, `flutter` Auth و `nakama` bridge مرتبط را بخوان.
4. Migrationهای 001/002/003 و تمام Edge Functionها را با هم تطبیق بده.
5. فایل‌های Project Notes، Auth Status، Supabase Implementation و Device Identity Audit را بخوان.
6. نسخه exact dependencyهای Supabase Flutter SDK، Nakama Dart SDK، Nakama Runtime و Deno/import map را ثبت کن.
7. فایل‌های حساس/backup، فایل‌های Generated، secret file و `windows/mesterblack.st` را وارد Build/Integration نکن. اگر فایل credential در مخزن فعلی وجود دارد، مقدار آن را باز نکن یا چاپ نکن؛ فقط مسیر و نوع ریسک را گزارش کن.

**خروجی Gate صفر:** جدول فایل‌ها، وضعیت فعلی، مشکل، طرح تغییر و تست لازم. سپس در همان Task ادامه بده؛ برای سؤال‌های تکراری منتظر کاربر نمان. اگر تناقض محصولی یا Secret لازم شد که راه‌حل امن ندارد، فقط همان بخش را Block کن و باقی حوزه‌های مستقل را ادامه بده.

#### 8.2. Scope فایل‌های مجاز

فقط در صورت نیاز واقعی و با Diff محدود:

- `supabase/config.toml`
- `supabase/migrations/*.sql` (Migration جدید additive؛ 001/002/003 overwrite نشوند)
- `supabase/functions/device-challenge/index.ts`
- `supabase/functions/register-account/index.ts`
- `supabase/functions/delete-account/index.ts`
- ایجاد `supabase/functions/nakama-session/index.ts`
- ایجاد `supabase/functions/username-sign-in/index.ts` یا نام نهایی با توجیه فنی
- تست‌های جدید زیر `supabase/tests/` و test helpers محدود
- Flutter Auth bridge/service files فقط در صورت نیاز به اتصال قرارداد Supabase
- Nakama bridge + ثبت hook در `nakama/src/index.ts` فقط برای قرارداد Assertion/Saga لازم
- `shared/docs/SUPABASE_IMPLEMENTATION.md`
- `shared/docs/AUTH_IMPLEMENTATION_STATUS.md`
- همین سند به‌عنوان `shared/docs/SUPABASE_COMPLETION_MASTER_FA.md`

هر فایل خارج از Scope نیاز به توضیح و تأیید جداگانه دارد.

#### 8.3. ترتیب پیاده‌سازی اجباری

**Phase A | Auth Contract**
- قرارداد واقعی username/password + email optional recovery را پیاده کن.
- تضاد مستندات email-first را با مشخصات فعلی همسان کن.
- راه‌حل سازگار با GoTrue/Supabase Auth را با عدم افشای email و عدم Enumeration بنویس.
- اگر alias یا SMTP/دامنه خارجی نیاز است، متغیر و پیش‌نیاز را مستند کن؛ مقدار را جعل نکن.
- ثبت‌نام/ورود/بازیابی را از نظر UX و error codes یکسان کن.

**Phase B | SQL/RLS**
- 001/002/003 را دقیق بررسی کن.
- Constraints، partial indexes، FKها، RLS و Grants را برای تمام جدول‌های exposed و حساس audit کن.
- تست explicit `anon` و `authenticated` برای select/insert/update/delete در `supabase/tests/` اضافه کن.
- تنها Migration additive جدید برای identity mapping و deletion Saga بساز/اصلاح کن.
- تابع‌های SECURITY DEFINER دارای `search_path = ''` باشند.
- قفل مشترک Login/Identity mapping/Deletion و immutable mapping پیاده شود.
- nonce replay prevention atomic باشد.
- Migration باید idempotent و قابل rollback/recovery باشد؛ عملیات destructive نداشته باشد.

**Phase C | Device challenge + registration**
- قرارداد Android 16-hex / iOS UUID فعلی را حفظ کن مگر تغییر هماهنگ Native+Edge+SQL+Test انجام شود.
- Challenge یک‌بار مصرف، TTL، nonce hash، P-256 public key/signature و canonical payload را verify کن.
- register-account را دقیقاً به lease/fencing/rate-limit RPCهای Migration 003 متصل کن.
- شکست ACK را با readback/reconcile مدیریت کن؛ از حذف عجولانه Auth User جلوگیری کن.
- signup no-email policy و optional recovery email را مطابق Phase A اجرا کن.

**Phase D | Username login + recovery**
- login فقط از مسیر امن و server-side mapping انجام شود.
- email/alias به کلاینت برنگردد.
- generic failures و rate limit داشته باشد.
- recovery فقط برای email مالکیت‌اثبات‌شده کار کند.
- Deep Link برای Android/iOS و Callback State/PKCE/nonce validate شود.
- در صورت نبود recovery email، رفتار دقیق (عدم امکان reset تا افزودن ایمیل) در UI/Docs اعلام شود.

**Phase E | Supabase ↔ Nakama**
- `nakama-session` بساز/تکمیل کن.
- Supabase JWT را با Supabase Auth server-side verify کن؛ `user_id` client را قبول نکن.
- deletion blocked status و module Probe را fail-closed بررسی کن.
- Assertion کوتاه‌عمر HMAC صادر کن؛ raw JWT را به Nakama Custom ID نده.
- Runtime Hookهای Before/After را در Nakama module فعال و identity link رزرو/تکمیل کن.
- `NAKAMA_HTTP_URL` باید HTTPS عمومی و قابل دسترسی از Edge باشد.
- HMAC nonce را فقط با تست replay واقعی قبول کن.

**Phase F | Deletion Saga**
- شروع Saga، pending state، retry، stage update، Nakama logout/delete، Supabase auth delete، trigger completion و release دستگاه را اجرا کن.
- حساب‌های قدیمی بدون mapping را inventory/blocked کن؛ نبود mapping را معادل نبود Nakama user نگیر.
- تمام مراحل idempotent و operation ID ثابت باشند.
- race ورود/حذف با PostgreSQL transaction tests پوشش داده شود.

**Phase G | Hardening/Operations**
- CORS allowlist، native no-origin policy، body size، request method، rate limits، abuse/CAPTCHA evaluation، safe error mapping و no-secret logs.
- check config `verify_jwt`: registration/device challenge unauthenticated but application-validated; username-sign-in pre-auth protected by anti-abuse; user-session/deletion functions require JWT; هر استثنا توضیح داده شود.
- `supabase/config.toml` و Edge Function config هم‌راستا باشند.
- keepalive workflow فقط audit شود؛ تغییر CI یا GitHub Actions بدون مجوز جداگانه ممنوع.

**Phase H | Tests & report**
- تست Deno واقعی برای تمام Edge Functionها (نه فقط `tsc` با stub).
- SQL migration parse/apply در PostgreSQL disposable؛ دوباره‌اجرا و rollback/recovery.
- RLS/Grant negative tests.
- race tests واقعی دو تراکنشی برای Login/Mapping/Deletion.
- Device crypto interop.
- Flutter tests/analyze.
- Nakama Runtime build با typings دقیق نسخه هدف و runtime integration tests.
- E2E signup/login/restore/refresh/logout/account switch/recovery/delete/retry.
- نتیجه هر مورد را `PASS / FAIL / NOT RUN / NOT VERIFIABLE` ثبت کن.

#### 8.4. موارد ممنوع

- هیچ deploy به Supabase hosted، هیچ اجرای migration روی پروژه remote و هیچ تغییر Dashboard/Secrets انجام نده.
- Production را نخوان/تغییر نده؛ Production هدف تست نیست.
- هیچ Secret یا credential را در پاسخ، log، فایل markdown، Flutter یا Git قرار نده.
- Dependency نصب/دانلود یا package update بدون اجازهٔ جداگانه ممنوع.
- Docker/Nakama/Postgres اصلی restart نشود.
- هیچ داده کاربری یا Auth User حذف/تغییر نکند.
- فایل‌های unrelated یا archive/backup پاک/جابجا نشوند.
- CI/workflow/GitHub Actions تغییر نکند.
- Merge، Push، Release یا deploy انجام نشود.
- `main`, `patch1`, `patch2` تغییر نکند.

#### 8.5. قالب گزارش پایان Bolt

1. Repo, Branch, Base SHA, Worktree status.
2. خلاصه معماری نهایی Auth و تصمیم username/password.
3. تمام فایل‌های اضافه/تغییرکرده با مسیر دقیق.
4. خلاصه هر Migration جدید و تمام RPC/Table/Policy/Grant.
5. فهرست Edge Functionها و رفتار Auth هرکدام.
6. فهرست Secret names و مقصد تنظیم؛ هیچ مقدار Secret.
7. تست‌ها: command، نسخه ابزار، تعداد pass/fail، خروجی واقعی.
8. نتیجه Build و Runtime.
9. شواهد عدم تغییر production/deploy.
10. موارد `NOT RUN`، دلیل و دستور اجرای بعدی.
11. Diff کامل یا patch قابل بررسی.
12. SHA-256 فایل‌های کلیدی و فایل نهایی.
13. ریسک‌ها، تصمیم‌های محصولی و blockerها.

**پایان موفق Task فقط زمانی مجاز است که Code/Diff بررسی شود، تست‌های ضروری PASS شوند و هیچ Blocker امنیتی مهم باقی نمانده باشد.**

---

## 9. معیار پذیرش نهایی

### A. پایگاه داده

- [ ] Migrationهای 001/002/003 بدون تغییر ناسازگار حفظ شده‌اند.
- [ ] Migration افزایشی هویت/Saga با schema موجود سازگار است.
- [ ] تمام جدول‌های exposed RLS فعال دارند.
- [ ] Grants کمینه و negative tests برای `anon`/`authenticated` ثبت شده‌اند.
- [ ] RPCهای service-only فقط به نقش سرور مجازند.
- [ ] Lease/fencing/rate limit و challenge single-use atomic هستند.
- [ ] deletion/mapping races در PostgreSQL واقعی PASS شده‌اند.

### B. Auth و ثبت‌نام

- [ ] Username/password قرارداد محصول را پیاده می‌کند.
- [ ] Username case-normalized و unique است.
- [ ] Display name می‌تواند تکراری باشد.
- [ ] Password policy server-side enforced است.
- [ ] ایمیل بازیابی optional است و تا تأیید مالکیت، verified محسوب نمی‌شود.
- [ ] Login هیچ email/Auth identifier را افشا نمی‌کند.
- [ ] User enumeration تست شده و رد می‌شود.
- [ ] Device registration limit فقط برای ساخت حساب جدید اعمال می‌شود.
- [ ] Duplicate request/ACK loss/lease expiration قابل reconcile است.

### C. Edge Functions

- [ ] Device challenge با P-256/nonce/TTL/single-use معتبر است.
- [ ] Register account با overloadهای hardened Migration 003 کار می‌کند.
- [ ] Username sign-in امن و بدون leakage است.
- [ ] `nakama-session` فقط پس از JWT verify و account status check Assertion می‌دهد.
- [ ] Delete account Saga durable و retryable است.
- [ ] CORS/Origin/body-size/rate-limit و error mapping بررسی شده است.
- [ ] Logs فاقد password/JWT/refresh token/device raw ID/secret هستند.

### D. Flutter/Nakama

- [ ] SDK session و secure storage بدون توکن موازی در AuthSession.
- [ ] Concrete Nakama bridge و coordinator lifecycle.
- [ ] HMAC Assertion کوتاه‌عمر، Replay-resistant و fail-closed.
- [ ] Nakama session token/refresh token مستقل و امن مدیریت می‌شوند.
- [ ] logout/account switch/delete موجب بستن Socket و invalidation می‌شوند.
- [ ] Runtime دقیق هدف build و تست شده است.

### E. Runtime/Stage

- [ ] Deno check/test واقعی PASS.
- [ ] PostgreSQL migration and policy tests PASS.
- [ ] Flutter test/analyze PASS.
- [ ] Nakama Runtime build/integration PASS.
- [ ] E2E کامل با حساب‌های disposable PASS.
- [ ] Migration و Edge Functionهای hosted هنوز Deploy نشده‌اند مگر آنکه در مجوز جداگانه تصویب شوند.

### F. مستندسازی

- [ ] `shared/docs/SUPABASE_IMPLEMENTATION.md` با وضعیت واقعی به‌روزرسانی شده.
- [ ] `shared/docs/AUTH_IMPLEMENTATION_STATUS.md` با وضعیت واقعی به‌روزرسانی شده.
- [ ] این فایل `shared/docs/SUPABASE_COMPLETION_MASTER_FA.md` در شاخه کاری قرار دارد.
- [ ] گزارش دقیق PASS/FAIL/NOT RUN و SHA وجود دارد.

---

## 10. آزمون‌های تاریخی و آزمون‌های این ممیزی

### 10.1. تست‌های تاریخی Candidate Flutter

در دفتر اجرای پروژه، Candidate Phase A v2 با Flutter 3.47.9 / Dart 3.13.7، تعداد 39/39 تست و `flutter analyze` بدون issue گزارش شده است. این نتیجه فقط Candidate را پوشش می‌دهد، نه ادغام در شاخه اصلی، Build کامل Android، Supabase Hosted یا E2E.

### 10.2. تست‌هایی که در این ممیزی روی Candidate V1 بازبینی‌شده اجرا شدند

فایل ورودی: `Mafia_Royale_Phase_B_Integration_Candidate_v1.zip`، materialize شده از Library؛ CRC فایل ZIP قبل از استخراج PASS شد.

| بررسی | نتیجه |
|---|---|
| ZIP integrity / CRC | PASS |
| `tests/static_contract_check.py` | PASS |
| `tests/sql_contract_check.py` | 14/14 PASS |
| `tests/phase_b_integration_contract_check.py` | PASS |
| `tests/device_protocol_interop_test.mjs` | PASS؛ 5 بررسی crypto/protocol |
| Flutter full tests/analyze در این محیط | NOT RUN |
| Deno runtime test | NOT RUN؛ Deno در محیط حاضر نبود |
| PostgreSQL execution | NOT RUN؛ psql در محیط حاضر نبود |
| Nakama Runtime exact-version build/E2E | NOT RUN |

این تست‌ها روی **کپی Candidate محلی** اجرا شدند؛ آن‌ها PASS شاخه GitHub یا Supabase Hosted نیستند. تست اولیه static که فقط فایل‌های محدود از ZIP را داشت اجرا نشد؛ پس از استخراج کامل ZIP تست static PASS شد.

### 10.3. گزارش تاریخی Workcopy Phase B

در Project Notes قبلی، Workcopy جداگانه و PostgreSQL مستقل گزارش کرده بود:

- Security Contract: 24/24 PASS
- Deletion Lock Model: 16/16 PASS
- SQL/Edge Contract: 14/14 PASS
- مجموع تست‌های شمارش‌پذیر: 54/54 PASS
- دو رقابت واقعی PostgreSQL: 2/2 PASS
- TypeScript Bridge check با TypeScript 5.9.3: PASS

این نتیجه‌ها متعلق به Workcopy و دیتابیس disposable آن گزارش‌اند؛ **آن‌ها ادغام در شاخه فعلی، اجرای Supabase Hosted یا Deploy را اثبات نمی‌کنند.** فایل Migration سخت‌سازی‌شده 005002 با SHA ثبت‌شده باید قبل از استفاده دوباره از منبع معتبر بازیابی و تطبیق داده شود.

---

## 11. کارهایی که فقط پس از مجوز مستقل انجام می‌شوند

موارد زیر خارج از مجوز فعلی کدنویسی در شاخه هستند:

1. Link کردن CLI به پروژه Supabase remote و هرگونه خواندن تنظیمات حساس.
2. اجرای Migration روی Supabase Stage میزبانی‌شده.
3. Deploy کردن Edge Functions.
4. Set/Rotate کردن Supabase Edge Secrets و Nakama secrets.
5. تغییر Auth provider settings، Email templates، SMTP، Redirect URL، CORS Dashboard یا rate limits.
6. اصلاح GitHub Actions/workflowها.
7. اجرای تست با حساب کاربری واقعی یا داده واقعی.
8. هرگونه Deploy/تغییر Production، Merge به `main` یا Release.

درخواست کاربر برای تکمیل کد، به‌تنهایی مجوز این عملیات محیطی/برگشت‌ناپذیر نیست.

---

## 12. انتقال Task بین عامل‌ها

طبق گردش کار پروژه، عامل‌ها به‌ترتیب زیر تلاش می‌شوند و فقط یک عامل در هر لحظه مالک تغییر اجرایی است:

1. Bolt.new
2. DeepSeek (`opencode/deepseek-v4.1-flash-free`)
3. Big Pickle (`opencode/big-pickle`)
4. MiMo (`opencode/mimo-v2.6-flash-free`)
5. Nemotron 3.5 Super VL
6. Hy4 Flash
7. Flint 40B

اگر Bolt به دلیل محدودیت سرویس، دسترسی، سهمیه، ابزار، خطای تست یا خروجی ناقص نتوانست Task را تکمیل کند، همان Scope، شاخه، Base SHA، فایل‌های تغییرکرده، Diff، خطاها و نتایج تست به عامل بعد منتقل شود. هیچ عامل بعدی نباید کار قبلی را کورکورانه پاک یا overwrite کند.

ChatGPT باید خروجی عامل را مستقل بازبینی کند، علت شکست‌ها را بررسی کند و هر اصلاح امن و قابل‌راستی‌آزمایی در محدوده مجاز را انجام دهد. هیچ PASS یا تغییر انجام‌نشده‌ای نباید ادعا شود.

---

## 13. منابع و اسناد مرجع

### اسناد پروژه

- `shared/PROJECT_NOTES.md`
- `shared/docs/SUPABASE_IMPLEMENTATION.md`
- `shared/docs/AUTH_IMPLEMENTATION_STATUS.md`
- `shared/docs/DEVICE_IDENTITY_IMPLEMENTATION_README.md`
- `shared/docs/DEVICE_IDENTITY_V2_AUDIT_REPORT.md`
- `shared/docs/DEPLOYMENT_CHECKLIST.md`
- Library: `Mafia Royale/Auth/SUPABASE_AUTH_EXECUTION_TRACKER.md`
- Library: `Mafia Royale/Auth/Mafia_Royale_Phase_B_Integration_Compatibility_Plan_FA_v2.md`
- Library: `Mafia Royale/Auth/PHASE_B_INTEGRATION_REPORT_FA.md`
- Library: `Mafia Royale/Auth/NAKAMA_AUTH_PROVIDER_REVIEW.md`
- Library: `Mafia Royale/Auth/FLUTTER_NAKAMA_BRIDGE_DESIGN.md`

### مستندات رسمی Supabase

- Password-based Auth: https://supabase.com/docs/guides/auth/passwords
- Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Edge Function authentication: https://supabase.com/docs/guides/functions/auth
- Authorization headers: https://supabase.com/docs/guides/functions/auth-headers
- Edge Function secrets: https://supabase.com/docs/guides/functions/secrets
- CLI config / `verify_jwt`: https://supabase.com/docs/guides/local-development/cli/config
- Supabase local Edge Function testing: https://supabase.com/docs/guides/functions/quickstart
- Remote deploy guide (reference only; not authorization to deploy): https://supabase.com/docs/guides/functions/deploy

---

## 14. وضعیت این سند در زمان تحویل به کاربر

| مورد | وضعیت |
|---|---|
| مخزن صحیح در Bolt وارد شده | تأیید توسط خروجی Bolt |
| شاخه کاری `task-supabase-nakama-auth` | گزارش کاربر: ساخته و فعال |
| ساختار چهار بخش اصلی `flutter/nakama/shared/supabase` | تأیید توسط خروجی read-only Bolt |
| Migrationهای 001/002/003 در مخزن | دیده‌شده در خروجی Bolt |
| Edge Functionهای اصلی register/device/delete | دیده‌شده در خروجی Bolt |
| `nakama-session` در مخزن اصلی | در خروجی tree اولیه مشاهده نشد؛ بررسی مجدد لازم |
| Migration افزایشی Saga نهایی | در مخزن فعلی تأیید نشده؛ نسخه Candidate V1 قدیمی است |
| Supabase hosted migration status | NOT VERIFIED / گزارش تاریخی: اجرا نشده |
| Edge Function hosted deploy status | NOT VERIFIED / گزارش تاریخی: Deploy نشده |
| Edge secrets configuration | NOT VERIFIED |
| Flutter/Nakama identity exchange production-like E2E | NOT RUN |
| Git base SHA از این گفت‌وگو | NOT VERIFIABLE |
| تغییر کد در شاخه فعال توسط ChatGPT | انجام نشده؛ دسترسی مستقیم GitHub/Bolt موجود نبود |
| اجرای Candidate offline checks این ممیزی | PASS طبق جدول بخش 10.2 |
| آماده Production | **NO** |

**تصمیم تحویل:** این سند یک Task و معیار پذیرش کامل برای اجرای Bolt و بازبینی مستقل است؛ آن را به‌عنوان تأیید تکمیل Supabase یا جایگزین تست/Deploy واقعی تلقی نکن. پس از دریافت Diff و گزارش Bolt، همین سند باید با نتایج واقعی به‌روزرسانی و نسخه 1.1 تحویل شود.
