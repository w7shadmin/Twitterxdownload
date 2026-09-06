/**
 * Bilingual support — Arabic (default) and English.
 *
 * The HTML ships with the Arabic text already written into it and
 * lang="ar" dir="rtl" on <html>, so search engines and anyone with
 * JavaScript disabled get real Arabic content, not an empty shell that
 * fills in later. This file only handles switching to English (and back)
 * and remembering the choice.
 *
 * To translate a new piece of text: put the Arabic in the HTML, add
 * data-i18n="some.key" to the element, and add both languages below.
 * For attributes use data-i18n-attr="placeholder:some.key".
 */
window.I18N = (function () {
  'use strict';

  var STRINGS = {
    ar: {
      // Brand: Arabic "وحش" (beast), written "w7sh" in Latin — the same
      // name in both scripts, matching the domain.
      'brand': 'وحش',
      'nav.how': 'كيف يعمل',
      'nav.faq': 'الأسئلة الشائعة',
      'nav.lang': 'English',

      'hero.title': 'حمّل الفيديوهات والصور من X بضغطة واحدة',
      'hero.sub': 'الصق رابط أي منشور عام من X (تويتر) واحصل على تحميل مباشر — بدون تطبيق وبدون تسجيل دخول.',

      'form.label': 'الصق رابط منشور أو حساب',
      'form.placeholder': 'الصق رابط منشور أو حساب من X…',
      'form.paste': 'لصق',
      'form.submit': 'احصل على روابط التحميل',
      'form.loading': 'جارٍ الجلب…',
      'form.hint': 'يدعم المنشورات العامة: فيديو وصور وصور متحركة. يمكنك أيضًا لصق رابط حساب لاختيار أحد أحدث منشوراته.',

      'disclaimer': 'للاستخدام الشخصي وللمحتوى الذي يحق لك تحميله. يُرجى احترام حقوق صانعي المحتوى وشروط استخدام المنصة. هذا الموقع غير تابع لـ X ولا لشركة X Corp.',

      'howto.title': 'كيف يعمل',
      'howto.1.num': '١',
      'howto.2.num': '٢',
      'howto.3.num': '٣',
      'howto.1.title': 'انسخ الرابط',
      'howto.1.body': 'من تطبيق X أو الموقع، اضغط على زر المشاركة وانسخ رابط المنشور.',
      'howto.2.title': 'الصق الرابط',
      'howto.2.body': 'الصق الرابط في الحقل أعلاه. يمكنك أيضًا لصق رابط حساب لتصفح أحدث منشوراته.',
      'howto.3.title': 'اختر الجودة وحمّل',
      'howto.3.body': 'اختر جودة الفيديو التي تناسبك، ثم احفظ الملف مباشرة على جهازك.',

      'meta.title': 'تحميل فيديو من تويتر X | Twitter Video Downloader — وحش',
      'meta.desc': 'تحميل فيديو من تويتر X مجانًا وبجودة عالية. الصق رابط المنشور واحفظ الفيديوهات والصور مباشرة على جهازك — بدون برامج وبدون تسجيل دخول.',

      'devices.title': 'أين يُحفظ الملف بعد التحميل؟',
      'devices.iphone.title': 'آيفون وآيباد',
      'devices.iphone.body': 'بعد الضغط على «تحميل»، يسألك سفاري عمّا تريد فعله بالملف — اختر «تنزيل». افتح بعدها تطبيق «الملفات» ثم مجلد «التنزيلات» لتجد الفيديو. ولنقله إلى ألبوم الصور، افتح الملف واضغط زر المشاركة ثم «حفظ الفيديو».',
      'devices.android.title': 'أندرويد',
      'devices.android.body': 'يبدأ التحميل مباشرة ويُحفظ الملف في مجلد «التنزيلات». يظهر عادةً في تطبيق المعرض أو الصور خلال دقائق، ويمكنك أيضًا فتحه من تطبيق «الملفات» ← «التنزيلات».',
      'devices.desktop.title': 'الكمبيوتر',
      'devices.desktop.body': 'يُحفظ الملف تلقائيًا في مجلد «التنزيلات» الخاص بمتصفحك. إذا كنت تفضّل اختيار مكان الحفظ في كل مرة، فعّل هذا الخيار من إعدادات المتصفح.',

      'notes.title': 'أشياء جيد معرفتها',
      'notes.quality.title': 'جودات متعددة',
      'notes.quality.body': 'يوفّر X عادةً عدة جودات لكل فيديو — من الجودة المنخفضة الموفّرة للبيانات وحتى أعلى جودة متاحة. ستظهر لك كل الخيارات لتختار منها.',
      'notes.media.title': 'كل الصور في المنشور',
      'notes.media.body': 'إذا احتوى المنشور على أكثر من صورة، ستحصل على جميع الصور بالدقة الأصلية، وليس الأولى فقط.',
      'notes.profile.title': 'تصفّح الحسابات',
      'notes.profile.body': 'عند لصق رابط حساب عام، نحاول عرض أحدث منشوراته التي تحتوي على وسائط. أحيانًا يقيّد X هذه الميزة مؤقتًا — عندها الصق رابط منشور مباشر.',
      'notes.private.title': 'الحسابات الخاصة',
      'notes.private.body': 'لا يعمل الموقع مع الحسابات الخاصة أو المحتوى المحمي. لا نطلب كلمة مرورك أبدًا ولا نستخدمها.',

      'faq.title': 'الأسئلة الشائعة',
      'faq.q1': 'هل استخدام الموقع مجاني؟',
      'faq.a1': 'نعم، الموقع مجاني بالكامل ويعتمد على الإعلانات المعروضة في الصفحة.',
      'faq.q2': 'هل أحتاج إلى تثبيت تطبيق؟',
      'faq.a2': 'لا. يعمل الموقع بالكامل داخل المتصفح على الجوال والكمبيوتر.',
      'faq.q3': 'هل يمكنني تحميل محتوى من حساب خاص؟',
      'faq.a3': 'لا. يعمل الموقع فقط مع المحتوى المتاح للعامة دون تسجيل دخول، ولا يطلب كلمة مرور حسابك إطلاقًا.',
      'faq.q4': 'هل التحميل قانوني؟',
      'faq.a4': 'التحميل مخصص للاستخدام الشخصي وللمحتوى الذي يحق لك حفظه، مثل منشوراتك أو محتوى حصلت على إذن بحفظه. تبقى حقوق النشر وشروط المنصة سارية على ما تفعله بالملف بعد تحميله.',
      'faq.q5': 'لماذا فشل تحميل الرابط؟',
      'faq.a5': 'قد يكون المنشور خاصًا أو محذوفًا أو مقيّدًا بالعمر، أو أن X يحدّ من الطلبات مؤقتًا. جرّب رابطًا عامًا آخر أو أعد المحاولة لاحقًا.',
      'faq.q6': 'هل يمكنني اختيار جودة الفيديو؟',
      'faq.a6': 'نعم. عند توفّر أكثر من نسخة للفيديو على X تظهر لك كل الجودات المتاحة — من الأصغر حجمًا وتوفيرًا للبيانات حتى أعلى جودة متاحة، مع تمييز الأفضل منها.',
      'faq.q7': 'هل يحتفظ الموقع بالفيديوهات التي أحمّلها؟',
      'faq.a7': 'لا. لا يخزّن الموقع أي فيديو أو صورة، ولا يحتفظ بسجل لما حمّلته. يُقرأ الرابط لحظة إرساله فقط ثم لا يُحفظ.',
      'faq.q8': 'لماذا لا تظهر خيارات الجودة أحيانًا؟',
      'faq.a8': 'خيارات الجودة تخص الفيديو فقط. الصور تُحمَّل دائمًا بالدقة الأصلية، كما يوفّر X بعض المقاطع القصيرة والصور المتحركة بنسخة واحدة فقط.',

      'result.quality': 'الجودة',
      'result.download': 'تحميل',
      'result.untitled': 'منشور بدون نص',
      'result.type.video': 'فيديو',
      'result.type.image': 'صورة',
      'result.type.gallery': 'عدة ملفات',

      'profile.title': 'أحدث المنشورات',
      'profile.hint': 'اختر منشورًا للحصول على روابط التحميل.',
      'profile.back': 'رجوع',
      'profile.video': 'فيديو',
      'profile.image': 'صورة',

      'error.network': 'تعذّر الاتصال — تحقّق من اتصالك بالإنترنت وحاول مرة أخرى.',
      'error.generic': 'حدث خطأ ما. يُرجى المحاولة مرة أخرى.',

      'support.line': 'الموقع مجاني بالكامل. إذا كان مفيدًا لك، يمكنك دعمه بفنجان قهوة ☕',
      'footer.rights': 'غير تابع لـ X أو X Corp.',
      'footer.about': 'عن الموقع',
      'footer.privacy': 'سياسة الخصوصية',
      'footer.terms': 'شروط الاستخدام',
      'ad.label': 'إعلان',
    },

    en: {
      'brand': 'w7sh',
      'nav.how': 'How it works',
      'nav.faq': 'FAQ',
      'nav.lang': 'العربية',

      'hero.title': 'Download videos & photos from X in one tap',
      'hero.sub': 'Paste a link to any public X (Twitter) post and get a direct download — no app, no login.',

      'form.label': 'Paste a post or profile link',
      'form.placeholder': 'Paste an X post or profile link…',
      'form.paste': 'Paste',
      'form.submit': 'Get Download Links',
      'form.loading': 'Fetching…',
      'form.hint': 'Works with public posts — video, images, and GIFs. You can also paste a profile link to pick from its recent posts.',

      'disclaimer': 'For personal use on content you have the right to download. Please respect creators’ rights and the platform’s terms of service. This site is not affiliated with X or X Corp.',

      'howto.title': 'How it works',
      'howto.1.num': '1',
      'howto.2.num': '2',
      'howto.3.num': '3',
      'howto.1.title': 'Copy the link',
      'howto.1.body': 'In the X app or website, tap share and copy the link to the post.',
      'howto.2.title': 'Paste it here',
      'howto.2.body': 'Paste the link in the box above. A profile link works too — you can browse its recent posts.',
      'howto.3.title': 'Pick a quality and download',
      'howto.3.body': 'Choose the video quality you want, then save the file straight to your device.',

      'meta.title': 'Twitter Video Downloader — Save X Videos & Photos | w7sh',
      'meta.desc': 'Free Twitter (X) video downloader. Paste a post link and save videos or photos straight to your device in your chosen quality — no app, no login.',

      'devices.title': 'Where does the file go after downloading?',
      'devices.iphone.title': 'iPhone and iPad',
      'devices.iphone.body': 'After you tap Download, Safari asks what to do with the file — choose Download. Then open the Files app and look in Downloads. To move it into your photo library, open the file, tap the share button, and choose Save Video.',
      'devices.android.title': 'Android',
      'devices.android.body': 'The download starts straight away and the file lands in your Downloads folder. It usually shows up in your Gallery or Photos app within a few minutes, or you can open the Files app and go to Downloads.',
      'devices.desktop.title': 'Computer',
      'devices.desktop.body': 'The file saves automatically to your browser\'s Downloads folder. If you would rather choose where each file goes, turn that option on in your browser settings.',

      'notes.title': 'Good to know',
      'notes.quality.title': 'Multiple qualities',
      'notes.quality.body': 'X usually offers several qualities per video — from a small, data-friendly size up to the highest available. You get all the options to choose from.',
      'notes.media.title': 'Every image in a post',
      'notes.media.body': 'If a post has more than one image, you get all of them at original resolution, not just the first.',
      'notes.profile.title': 'Browsing profiles',
      'notes.profile.body': 'Paste a public profile link and we’ll try to show its recent posts with media. X sometimes limits this — when it does, paste a direct post link instead.',
      'notes.private.title': 'Private accounts',
      'notes.private.body': 'This doesn’t work on private accounts or protected content. It never asks for or uses your password.',

      'faq.title': 'Frequently asked questions',
      'faq.q1': 'Is this free to use?',
      'faq.a1': 'Yes. It’s completely free, supported by the ads on this page.',
      'faq.q2': 'Do I need to install an app?',
      'faq.a2': 'No. It runs entirely in your browser, on mobile or desktop.',
      'faq.q3': 'Can I download from private accounts?',
      'faq.a3': 'No. It only works on content that is publicly viewable without logging in, and never asks for your password.',
      'faq.q4': 'Is downloading legal?',
      'faq.a4': 'Downloading is intended for personal use on content you have the right to save, such as your own posts or content shared with permission. Copyright and the platform’s terms still apply to what you do with the file afterward.',
      'faq.q5': 'Why did a link fail?',
      'faq.a5': 'The post may be private, deleted, or age-restricted, or X may be rate-limiting requests. Try another public link, or try again later.',
      'faq.q6': 'Can I choose the video quality?',
      'faq.a6': 'Yes. When X offers more than one version of a video you get every available quality — from a small, data-friendly size up to the highest available, with the best one marked for you.',
      'faq.q7': 'Does the site keep the videos I download?',
      'faq.a7': 'No. Nothing is stored — no videos, no images, and no record of what you downloaded. The link is read at the moment you submit it and not saved afterwards.',
      'faq.q8': 'Why don\'t I always see quality options?',
      'faq.a8': 'Quality options apply to video only. Images always download at their original resolution, and X provides some short clips and GIFs in a single version only.',

      'result.quality': 'Quality',
      'result.download': 'Download',
      'result.untitled': 'Untitled post',
      'result.type.video': 'Video',
      'result.type.image': 'Image',
      'result.type.gallery': 'Multiple files',

      'profile.title': 'Recent posts',
      'profile.hint': 'Pick a post to get its download links.',
      'profile.back': 'Back',
      'profile.video': 'Video',
      'profile.image': 'Image',

      'error.network': 'Network error — check your connection and try again.',
      'error.generic': 'Something went wrong. Please try again.',

      'support.line': 'This site is completely free. If it helped you, you can support it with a coffee ☕',
      'footer.rights': 'Not affiliated with X or X Corp.',
      'footer.about': 'About',
      'footer.privacy': 'Privacy Policy',
      'footer.terms': 'Terms of Use',
      'ad.label': 'Advertisement',
    },
  };

  var STORAGE_KEY = 'w7sh-lang';
  var current = 'ar';

  function t(key) {
    var table = STRINGS[current] || STRINGS.ar;
    return table[key] != null ? table[key] : (STRINGS.ar[key] != null ? STRINGS.ar[key] : key);
  }

  function apply(lang) {
    current = STRINGS[lang] ? lang : 'ar';
    var isRtl = current === 'ar';

    document.documentElement.setAttribute('lang', current);
    document.documentElement.setAttribute('dir', isRtl ? 'rtl' : 'ltr');

    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = t(nodes[i].getAttribute('data-i18n'));
    }

    var attrNodes = document.querySelectorAll('[data-i18n-attr]');
    for (var j = 0; j < attrNodes.length; j++) {
      var spec = attrNodes[j].getAttribute('data-i18n-attr').split(':');
      if (spec.length === 2) attrNodes[j].setAttribute(spec[0], t(spec[1]));
    }

    // Swap the page title and meta description too, so a visitor who
    // switches to English gets an English tab title and an English
    // description if they share the link. (Search engines index the
    // Arabic that ships in the HTML — this is for people, not crawlers.)
    if (STRINGS[current]['meta.title']) {
      document.title = t('meta.title');
      var descTag = document.querySelector('meta[name="description"]');
      if (descTag) descTag.setAttribute('content', t('meta.desc'));
    }

    // Whole-block switching, used by the long-form legal pages where
    // per-string keys would be unwieldy.
    var blocks = document.querySelectorAll('.lang-block[data-lang]');
    for (var k = 0; k < blocks.length; k++) {
      blocks[k].hidden = blocks[k].getAttribute('data-lang') !== current;
    }

    try {
      localStorage.setItem(STORAGE_KEY, current);
    } catch (e) {
      /* private mode — the choice just won't persist */
    }

    document.dispatchEvent(new CustomEvent('languagechange', { detail: { lang: current } }));
  }

  function init() {
    // The homepages are separate URLs (/ is English, /ar/ is Arabic) and
    // each ships its own language in the HTML, so the URL decides — not a
    // stored preference. Otherwise someone who once picked English would
    // land on /ar/ and see the page rewritten into the wrong language.
    var hasLangBlocks = document.querySelector('.lang-block[data-lang]') !== null;
    if (!hasLangBlocks) {
      apply(document.documentElement.getAttribute('lang') === 'ar' ? 'ar' : 'en');
      return;
    }

    // The long-form legal pages still hold both languages in one page and
    // switch between them with the button, remembering the choice.
    var saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      /* ignore */
    }
    apply(saved === 'ar' ? 'ar' : 'en');
  }

  function toggle() {
    apply(current === 'ar' ? 'en' : 'ar');
  }

  return { t: t, apply: apply, init: init, toggle: toggle, get lang() { return current; } };
})();
