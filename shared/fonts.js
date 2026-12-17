/* Shared Google Fonts loader. Keep each page's existing font weights. */
(() => {
  'use strict';
  const profiles = {
    'recruitment': ['500;600;700', '400;500;700;900'],
    'standard': ['500;600;700', '700'],
    'bot': ['500;600;700', '500;700'],
    'guide': ['500;600;700', ''],
    'admin': ['400;500;600;700', ''],
    'chronicle': ['400;500;600;700', '700']
  };
  const profile = profiles[document.currentScript?.dataset.umFonts];
  if (!profile || document.getElementById('um-font-styles')) return;
  const [teko, zen] = profile;
  for (const origin of ['https://fonts.googleapis.com', 'https://fonts.gstatic.com']) {
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = origin;
    if (origin.includes('gstatic')) link.crossOrigin = 'anonymous';
    document.head.append(link);
  }
  const fonts = document.createElement('link');
  fonts.id = 'um-font-styles';
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700;800;900'
    + '&family=Teko:wght@' + teko
    + (zen ? '&family=Zen+Maru+Gothic:wght@' + zen : '')
    + '&display=swap';
  fonts.media = 'print';
  fonts.addEventListener('load', () => {
    fonts.media = 'all';
    window.dispatchEvent(new Event('um:fontstylesready'));
  }, {once: true});
  document.head.append(fonts);
})();
