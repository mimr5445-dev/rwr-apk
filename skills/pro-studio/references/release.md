# البناء والاختبار والنشر على Android

## قبل البدء
- ابحث عن طريقة موجودة: `gh run list`، `gh release list`، ومجلد `.github/workflows` في **كل الفروع**.
- النشر في مستودع عام علني. انشر عندما يطلب المستخدم نسخة للتحميل، والتزم بفرعك وقواعد بيئتك.

## تغليف تطبيق ويب داخل APK
1. ابنِ الحزمة إلى `app/src/main/assets/web`، بمسارات نسبية (`base: './'`).
2. انسخ `templates/WebHostActivity.kt`، وغيّر الحزمة والثوابت في آخره.
3. عرّف النشاط في `AndroidManifest.xml`. أبقِ الشاشة القديمة متاحة إن وُجدت.
4. في الصفحة: عرّف `window.appBack()`، واحفظ المشروع عند `visibilitychange`.
5. للحفظ: `AppHost.beginSave(name, mime)`، ثم `appendSave(id, base64)` بأجزاء أقل من 1 ميغابايت، ثم `endSave(id)` الذي يعيد مكان الملف.

القالب يخدم الصفحة من عنوان https محجوز لهذا الغرض. لو فتحتها من `file://` لتعطل ترميز الفيديو وبعض التخزين.

## البناء عندما تكون خوادم Google محجوبة عندك
لا تحاول بناء APK محلياً. استخدم `templates/build-apk.yml` على GitHub Actions:
1. **build:** يبني ويحفظ مفتاح توقيع ثابتاً.
2. **smoke:** يثبّت APK على محاكي حقيقي، ويشغّل السيناريو، ويرفع الصور والتقرير.
3. **publish:** ينشر الإصدار فقط إذا نجح ما قبله.

انسخ `smoke.sh` و`smoke.mjs` وسيناريو `smoke.json` إلى المجلد المذكور في `TEST_DIR`.

## قراءة النتائج عبر API فقط
تنزيل السجلات والملفات قد يكون محجوباً، لذلك يكتب القالب التقرير كملاحظات على العملية، والصور ككائنات git:
```sh
gh api repos/OWNER/REPO/actions/runs/RUN/jobs --jq '.jobs[]|[.id,.name,.conclusion]|@tsv'
gh api repos/OWNER/REPO/check-runs/JOB/annotations --jq '.[].message'
gh api repos/OWNER/REPO/git/blobs/SHA --jq .content | base64 -d > shot.png
```
**افتح الصور حتى لو كانت كل العلامات خضراء.**

## الإصدار
- ارفع `versionCode` و`versionName` مع كل نشر.
- الرخص والحقوق مكتملة قبل النشر.
- المفتاح في المستودع العام مكشوف للجميع. استخدم سراً باسم `DEBUG_KEYSTORE_B64` ينشئه المالك إن أراد تحديثات دائمة فوق النسخة نفسها. لا تطلب منه إرسال المفتاح في المحادثة.
- في ملاحظات الإصدار: هل يجب حذف النسخة القديمة؟ ماذا سيفقد؟ ما أقل نسخة Android؟
- هذه نسخة تجربة. متجر Play يحتاج نسخة release موقّعة بمفتاح المالك.

## فحص Kotlin محلياً دون Android SDK
إن كان PyPI وGitHub متاحين: حزمة `jdk4py` فيها Java، وحزمة `kotlin-jupyter-kernel` فيها المترجم `K2JVMCompiler`، وملف `android.jar` موجود في مستودع `Sable/android-platforms`. هذا يكشف أخطاء الأنواع خلال ثوانٍ قبل انتظار البناء، لكنه لا يغني عنه.
