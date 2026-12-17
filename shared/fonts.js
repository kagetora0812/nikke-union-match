/* Shared Google Fonts loader. Keep each page's existing font weights. */
(() => {
  'use strict';
  const script = document.currentScript;
  const useLocalTeko = script?.dataset.umFonts === 'index';
  const profiles = {
    'index': ['', '400;500;700;900'],
    'recruitment': ['500;600;700', '400;500;700;900'],
    'standard': ['500;600;700', '700'],
    'bot': ['500;600;700', '500;700'],
    'guide': ['500;600;700', ''],
    'admin': ['400;500;600;700', ''],
    'chronicle': ['400;500;600;700', '700']
  };
  const profile = profiles[script?.dataset.umFonts];
  if (!profile || document.getElementById('um-font-styles')) return;
  const [teko, zen] = profile;
  if (useLocalTeko) {
    // INDEX's first-screen Latin text must not flash a system font.
    // These WOFF2 files are the same Google Fonts Teko subsets, with OFL included.
    const subsets = [
      [
        "devanagari",
        "U+0900-097F, U+1CD0-1CF4, U+1CF7-1CF9, U+200C-200D, U+20A8, U+20B9, U+20F0, U+25CC, U+A830-A839, U+A8E0-A8FF, U+11B00-11B0A"
      ],
      [
        "latin-ext",
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF"
      ],
      [
        "latin",
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"
      ]
    ];
    // Google's iPhone/iPad Latin subset has slightly different hinted metrics.
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const fontUrl = name => new URL('fonts/teko-' + (ios && name === 'latin' ? 'ios-latin' : name) + '.woff2', script.src).href;
    const preload = document.createElement('link');
    preload.rel = 'preload';
    preload.as = 'font';
    preload.type = 'font/woff2';
    preload.crossOrigin = 'anonymous';
    preload.href = fontUrl('latin');
    document.head.append(preload);
    const style = document.createElement('style');
    style.textContent = subsets.flatMap(([name, range]) =>
      [500, 600, 700].map(weight =>
        `@font-face { font-family: "Teko"; font-style: normal; font-weight: ${weight}; font-display: block; src: url("${fontUrl(name)}") format("woff2"); unicode-range: ${range}; }`
      )
    ).join('\n');
    document.head.append(style);
  }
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
    + (teko ? '&family=Teko:wght@' + teko : '')
    + (zen ? '&family=Zen+Maru+Gothic:wght@' + zen : '')
    + '&display=swap';
  // Preserve the pre-optimization first-paint order on installed iPhones only.
  // The normal browser and every other page keep asynchronous font loading.
  const installedPhoneIndex = useLocalTeko && /iPhone|iPod/.test(navigator.userAgent) &&
    (navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches);
  if (installedPhoneIndex) {
    fonts.setAttribute('blocking', 'render');
    fonts.media = 'all';
  } else {
    fonts.media = 'print';
  }
  fonts.addEventListener('load', () => {
    fonts.media = 'all';
    window.dispatchEvent(new Event('um:fontstylesready'));
  }, {once: true});
  document.head.append(fonts);
})();
