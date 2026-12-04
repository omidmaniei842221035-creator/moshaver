# آموزش آزمایشی صدای فارسی Piper روی GPU ابری

این مسیر، آماده‌سازی دادهٔ عمومی، fine-tune کردن Piper، خروجی ONNX و بسته‌بندی سازگار با موتور آفلاین همین برنامه را فراهم می‌کند. **در این تغییر هیچ داده، checkpoint یا مدل دانلود نشده و آموزشی اجرا نشده است.** فایل‌های حجیم داخل `training/` در Git نادیده گرفته می‌شوند.

## فایل‌ها

- `mana_piper_colab.ipynb` — دفترچهٔ Google Colab؛ GPU را در Runtime انتخاب کنید و سلول‌ها را به‌ترتیب اجرا کنید.
- `prepare_public_dataset.py` — خواندن ManaTTS، نگه‌داشتن ردیف‌های `HIGH`، تبدیل صوت به mono/22,050 Hz و ساخت split ثابت train/held-out.
- `package_voice.py` — دریافت جفت ONNX و `.onnx.json` و ساخت wrapper و تکه‌های `window.TTS_PART` برای بارگذار این برنامه.
- `requirements.txt` — وابستگی‌های سبک آماده‌سازی داده؛ وابستگی‌های آموزشی Piper جدا نصب می‌شوند.
- `test_training_helpers.py` — آزمون‌های آفلاینِ split، پالایش متن و قالب بسته‌بندی.

منابع و pinهای notebook: [دادهٔ ManaTTS](https://huggingface.co/datasets/MahtaFetrat/Mana-TTS)، [راهنمای آموزش Piper](https://github.com/OHF-Voice/piper1-gpl/blob/245850d8bf196dea4934b90536d58bbb3b48a216/docs/TRAINING.md)، [checkpoint فارسی amir](https://huggingface.co/datasets/rhasspy/piper-checkpoints/tree/75145195cb7fcfbc5b4daf5b32cc3f9a80a09f5b/fa/fa_IR/amir/medium). کارت داده ManaTTS مجوز CC0 1.0 را اعلام می‌کند.

## اجرا در Colab

1. دفترچه را باز کنید و از **Runtime → Change runtime type → GPU** یک GPU انتخاب کنید. زمان اجرای واقعی به GPU و اندازهٔ shard بستگی دارد.
2. دفترچه، commit مشخص Piper را checkout می‌کند، وابستگی‌های آموزش و `espeak-ng` را نصب و افزونهٔ align را می‌سازد.
3. به‌طور پیش‌فرض فقط `dataset/dataset_part_001.parquet` (حدود 464 MB) از ManaTTS دریافت می‌شود؛ revision آن ثابت است. split پیش‌فرض، بر اساس hash نام فایل و بدون هم‌پوشانی، 90٪ train و 10٪ held-out است و فقط ردیف‌های `HIGH` نگه داشته می‌شوند.
4. مدل پایهٔ رسمیِ Piper فارسی `fa_IR-amir-medium` از revision ثابت checkpoint دریافت می‌شود. فایل checkpoint حدود 849 MB است. notebook آن را با `--model.warmstart_ckpt` به‌عنوان شروع fine-tune می‌دهد؛ این گزینه از resume کردن یک اجرای قبلی (`--ckpt_path`) متفاوت است.
5. دفترچه خروجی ONNX و پیکربندی متناظر، سپس بستهٔ وب و ZIP را می‌سازد.

برای استفاده از کل corpus، که صفحهٔ داده اندازهٔ آن را حدود 35.9 GB و 64 هزار ردیف گزارش می‌کند، در سلول آماده‌سازی `--data-files 'dataset/*.parquet' --revision main` بگذارید. این کار عمداً پیش‌فرض نیست: دریافت، فضای دیسک و آموزش روی تمام داده می‌تواند بسیار پرهزینه و طولانی باشد. تعداد ساعت و میانگین طول جملهٔ آماده‌شده را از `prepared-summary.json` بخوانید.

## آموزش محلیِ داده و آماده‌سازی

نیازمندی‌های آماده‌سازی (نه PyTorch/Piper train):

```bash
python -m pip install -r training/requirements.txt
python training/prepare_public_dataset.py \
  --output-dir training/data/mana-part001 \
  --data-files 'dataset/dataset_part_001.parquet' \
  --revision 2f003653516375df15285ed210a26b7f5c9ba715
```

خروجی شامل `wavs/`, `metadata.csv` (فقط train)، `metadata.heldout.csv`، `eval-prompts.tsv` (۲۴ متن ثابت برای مقایسهٔ شنیداری) و `prepared-summary.json` است. split ثابت به نام فایل وابسته است؛ اگر منبع یا revision را عوض کنید، خروجی و ارزیابی را دوباره بسازید. ردیف‌های `MIDDLE` به‌طور پیش‌فرض کنار گذاشته می‌شوند؛ `--match-quality all` برای آزمایش امکان‌پذیر است. ستون CER در summary گزارش می‌شود و می‌توان با `--max-cer 0.10` یک آستانهٔ اختیاری هم اعمال کرد؛ CER در این مجموعه اختلاف hypothesis با transcript پذیرفته‌شده است و به‌تنهایی اندازه‌گیری مستقیم کیفیت صوت نیست.

برای آموزش بیرون از دفترچه، از راهنمای رسمی Piper پیروی کنید. دفترچه این commit را pin می‌کند:

```text
OHF-Voice/piper1-gpl @ 245850d8bf196dea4934b90536d58bbb3b48a216
```

روش نصب راهنمای Piper: نصب بسته‌های سیستمی `build-essential cmake ninja-build espeak-ng`، سپس `pip install -e '.[train]'`، اجرای `./build_monotonic_align.sh` و `python setup.py build_ext --inplace`. ورودی `fit` باید از `metadata.csv` و پوشهٔ WAV استفاده کند؛ زبان eSpeak برابر `fa` و نرخ نمونه‌برداری 22,050 Hz است. دفترچه مدت اجرا را بر اساس تعداد pass هدف و میانگین طول قطعه محاسبه می‌کند؛ برای تنظیم تعداد epoch از راهنمای `docs/TRAINING.md` همان نسخه استفاده کنید. یک اجرای کوتاه صرفاً سلامت مسیر را می‌سنجد و **معیار کیفیت یا آماده‌بودن برای انتشار نیست**.

## ارزیابی — پیش از جایگزینی صداهای فعلی

- `metadata.heldout.csv` با hash قطعی از train کنار گذاشته شده و در `--data.csv_path` به آموزش داده نمی‌شود. آن را برای نمونه‌های آزمون نگه دارید.
- پس از بسته‌بندی صدای آزمایشی، چند متن یکسان از held-out را در برنامه با امیر، مانا و صدای تازه، در تنظیمات نزدیک و با شناسهٔ آزمایشی جداگانه، گوش کنید. اگر لازم است مقایسه بی‌طرف‌تر باشد، نام نمونه‌ها را پنهان و برای هرکدام فهم‌پذیری، تلفظ، مکث/آهنگ، طبیعی‌بودن و artifact صوتی را جدا امتیاز دهید. نتایج را پیش از تغییر صداهای پیش‌فرض ثبت کنید.
- این split فقط از دادهٔ همین fine-tune کنار گذاشته شده است؛ مدل پایهٔ مانا که قبلاً روی ManaTTS آموزش دیده ممکن است این utteranceها را قبلاً دیده باشد. بنابراین مقایسه با مانای موجود، آزمون کاملاً مستقلِ «ندیدن داده» نیست. برای ادعای تعمیم مستقل، یک مجموعهٔ جداگانه با مجوز مناسب لازم است.
- کیفیت بهتر تضمین نمی‌شود. همین داده، تک‌گوینده و همان خانوادهٔ مدل، ممکن است خروجی را مشابه یا حتی بدتر کند. ارزیابی شنیداری و بررسی transcript مهم‌اند؛ `val_mel` یا MOS به‌تنهایی جای داوری شنیداری را نمی‌گیرند.

## نصب خروجی در برنامه

`package_voice.py` مدل را از API جدا نمی‌کند؛ فقط فایل مدل را برای loader داخلی فعلی بسته‌بندی می‌کند. دستور دفترچه نمونه‌ای شبیه این اجرا می‌کند:

```bash
python training/package_voice.py \
  --onnx training/artifacts/fa_IR-mana-exp-medium.onnx \
  --config training/artifacts/fa_IR-mana-exp-medium.onnx.json \
  --output-dir training/artifacts/mana-exp-web \
  --voice-id mana-exp --name 'مانا آزمایشی' --gender f
```

در پوشهٔ خروجی، جفت ONNX و JSON، `voice-mana-exp.js`، تکه‌های `mana-exp-0.js` به بعد، `manifest-entry.js.txt` و `PROVENANCE.txt` قرار می‌گیرند. برای ادغام:

1. `voice-mana-exp.js` و همهٔ `mana-exp-*.js` را در `voices/` کپی کنید.
2. یک ردیف تولیدشده در `manifest-entry.js.txt` را به آرایهٔ `window.TTS_VOICE_LIST` در `voices/manifest.js` اضافه کنید. مدل آزمایشی را با `id` جدا نگه دارید و فعلاً امیر/مانا را جایگزین نکنید.
3. `PROVENANCE.txt` را همراه مجوزها/کارت مدل در `lib/tts/licenses/` نگه دارید و پیش از بازتوزیع، شرایط upstream را بازبینی کنید.
4. صفحه را بارگذاری مجدد کنید و صدای تازه را از فهرست انتخاب کنید. `sw.js` فایل‌های `.js` داخل `voices/` را پس از دریافت موفق cache می‌کند؛ inference در ONNX Runtime مرورگر است و درخواست سرویس گفتار/API ندارد. در نصب وب، نخستین دریافت فایل‌های تازه از همان میزبان برنامه انجام می‌شود؛ در `file://` باید همهٔ فایل‌های بسته کنار برنامه باشند.
5. سازگاری آواها را هم بررسی کنید: config باید `phoneme_id_map` و `espeak.voice=fa` داشته باشد؛ اگر `TTS.synth(...).missing` در آزمون مرورگر نویسه گزارش کرد، پیش از استفادهٔ واقعی نگاشت واج را بررسی کنید.

## مجوز و بازتوزیع

صفحهٔ ManaTTS مجوز داده را CC0 1.0 اعلام می‌کند و در کنار آن منع استفاده برای جعل هویت، سرقت هویت و تقلب را گوشزد می‌کند. کارت مدل checkpoint رسمی Piper نیز CC0 را برای دادهٔ مدل پایه ذکر می‌کند. پیش از انتشار مدل مشتق‌شده، شرایط جاری منابع و وضعیت مجوز وزن‌ها را دوباره تأیید و منابع را در provenance نگه دارید؛ مجوز کد آموزشی به‌تنهایی مجوز وزن مدل نیست. از checkpointهای ناشناس/بررسی‌نشده استفاده نکنید؛ checkpointهای PyTorch ممکن است فایل pickle باشند.
