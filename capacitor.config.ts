import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.timoza.app', appName: 'TIMOZA', webDir: 'apps/web/dist',
  android: { path: 'apps/android', allowMixedContent: false },
  server: { androidScheme: 'https' },
  plugins: { LocalNotifications: { smallIcon: 'ic_stat_timoza', iconColor: '#4caa89' } },
};
export default config;
