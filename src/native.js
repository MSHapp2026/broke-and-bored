// Native features for the iPhone and Android apps. Bundled into www/native.js by scripts/build-web.mjs
// and loaded only in the native builds. The web app works without it.
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Browser } from '@capacitor/browser';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { CapacitorCalendar } from '@ebarooni/capacitor-calendar';

const native = Capacitor.isNativePlatform();

window.BBNative = native ? {
  platform: Capacitor.getPlatform(),

  // Returns { lat, lng } or throws with a message the app can show.
  async locate() {
    let perm = await Geolocation.checkPermissions();
    if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') perm = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
    if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') throw new Error('Location is off for Broke & Bored. Turn it on in Settings, or type a zip code.');
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  },

  // Opens the phone's own "new event" screen, filled in. The user confirms or cancels there.
  async addToCalendar({ title, location, start, end, url, notes }) {
    await CapacitorCalendar.createEventWithPrompt({ title, location, startDate: start, endDate: end, url, description: notes });
  },

  // Ticket and event pages open in an in-app browser sheet.
  open(url) { return Browser.open({ url, presentationStyle: 'popover', toolbarColor: '#ff5a36' }); },

  ready() { SplashScreen.hide().catch(() => {}); }
} : null;

if (native) {
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {}); // light text on the tomato header
}
