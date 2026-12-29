// Native features for the iPhone and Android apps. Bundled into www/native.js by scripts/build-web.mjs
// and loaded only in the native builds. The web app works without it.
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Browser } from '@capacitor/browser';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { CapacitorCalendar } from '@ebarooni/capacitor-calendar';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';

const REMIND_IDS = [101, 102, 103, 104]; // the Friday reminders, one per upcoming Friday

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

  ready() { SplashScreen.hide().catch(() => {}); },

  // Opens the phone's own share sheet (Messages, WhatsApp, Instagram and so on). The person picks
  // who to send it to there; the app never sees their contacts. Returns false if they cancel.
  async share({ title, text, url }) {
    try { await Share.share({ title, text, url, dialogTitle: 'Invite friends' }); return true; }
    catch (e) { if (/cancel/i.test(e && e.message || '')) return false; throw e; }
  },

  // Friday "free this weekend" reminders. They are scheduled on the phone itself: no server,
  // nothing sent anywhere. The app reschedules them each time it opens, with fresh counts.
  remind: {
    // Asks for permission to show notifications. Returns true if allowed.
    async allow() {
      let p = await LocalNotifications.checkPermissions();
      if (p.display === 'prompt' || p.display === 'prompt-with-rationale') p = await LocalNotifications.requestPermissions();
      return p.display === 'granted';
    },
    // list: [{ at: epoch ms, title, body }], at most 4.
    async set(list) {
      await LocalNotifications.cancel({ notifications: REMIND_IDS.map(id => ({ id })) });
      if ((await LocalNotifications.checkPermissions()).display !== 'granted') return false;
      await LocalNotifications.schedule({ notifications: list.slice(0, REMIND_IDS.length).map((n, i) => ({
        id: REMIND_IDS[i], title: n.title, body: n.body,
        schedule: { at: new Date(n.at), allowWhileIdle: true }, extra: { open: 'weekend' }
      })) });
      return true;
    },
    off() { return LocalNotifications.cancel({ notifications: REMIND_IDS.map(id => ({ id })) }); },
    // Calls back with the notification's extra data when the user taps one.
    onTap(cb) { LocalNotifications.addListener('localNotificationActionPerformed', a => cb((a.notification && a.notification.extra) || {})); }
  }
} : null;

if (native) {
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {}); // light text on the tomato header
}
