import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.realtrucksimulator.game',
  appName: 'Real Truck Simulator 3D',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0b0f17',
    allowMixedContent: false,
  },
};

export default config;
