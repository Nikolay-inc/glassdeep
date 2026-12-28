import type { CapacitorConfig } from '@capacitor/cli';

// appId закрепляется за игрой при первой загрузке в магазины, потом его не менять.
const DARK = '#120d0a';

const config: CapacitorConfig = {
  appId: 'com.severgames.glassdeep',
  appName: 'Glassdeep',
  webDir: 'dist',
  backgroundColor: DARK,
  // Игра рисуется под вырезом и полоской «домой», отступы панелей считает сама: --top и --bottom в style.css.
  ios: { contentInset: 'never', backgroundColor: DARK },
  android: { backgroundColor: DARK },
  plugins: {
    // Прячет заставку игра, когда готов первый кадр: src/lifecycle.ts.
    SplashScreen: { launchAutoHide: false, launchShowDuration: 1500, backgroundColor: DARK, showSpinner: false },
  },
};

export default config;
