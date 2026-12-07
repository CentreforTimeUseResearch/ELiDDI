# Android mobile testing (USB debugging)

How to run the ELiDDI dev server on a PC and view and debug it in Chrome on a real Android phone over USB. Last verified on a Moto G53 5G (Android 14), Windows 11, adb 1.0.41 (`C:\platform-tools`).

## One-time setup

1. **Phone:** Settings > About phone > tap _Build number_ 7 times to enable Developer options.
2. **Phone:** Settings > System > Developer options > turn on **USB debugging**.
3. **PC:** install Android platform-tools and put the folder on `PATH` (here `C:\platform-tools`). Check with `adb version`.

## Each session

1. Plug the phone in by USB and unlock it.
2. Check the connection:
   ```bash
   adb devices -l
   ```
   - `device` is good.
   - `unauthorized` means the phone is showing an "Allow USB debugging?" prompt. Tap **Allow**, preferably with "Always allow from this computer" ticked. If it stays `unauthorized`, run `adb kill-server && adb start-server` and check again.
   - An empty list means a charge-only cable, or the USB mode needs to be "File transfer".
3. Start the dev server on the PC:
   ```bash
   npm run dev:local
   ```
   This runs with `server_accounts` off (no backend needed). Add `-- --with-server` if you need the backend and logins; see `docs/server-accounts-test.md`.
4. Make the phone's `localhost:5173` point at the PC's dev server:
   ```bash
   adb reverse tcp:5173 tcp:5173
   ```
   Using `localhost` on the phone is a secure context, so features that need HTTPS (service workers and similar) still work. There is no need for `--host` or the PC's LAN IP, and it works when the phone is off Wi-Fi.
5. Open the page on the phone, either by typing `http://localhost:5173/` in Chrome or with:
   ```bash
   adb shell am start --user current -a android.intent.action.VIEW -d http://localhost:5173/
   ```
   `--user current` matters on phones with more than one user profile. This one has a secondary profile, and without the flag some `adb shell` commands fail with `Shell does not have permission to access user 11`.

## Remote DevTools (console, inspector, network, device emulation off)

Option A, in Chrome on the PC: open `chrome://inspect/#devices`, make sure _Discover USB devices_ is ticked, and click **inspect** under the `localhost:5173` tab.

Option B, for scripts and agents: forward Chrome's DevTools socket and read the page list:

```bash
adb forward tcp:9222 localabstract:chrome_devtools_remote
curl http://localhost:9222/json     # lists every open phone tab with a webSocketDebuggerUrl
```

The list includes all of the phone's open Chrome tabs, not only ELiDDI. Pick the `localhost:5173` one and leave the others alone. An agent can attach with Chrome DevTools Protocol over the `webSocketDebuggerUrl`.

## Useful extras

- Screenshot to the PC: `adb exec-out screencap -p > shot.png`
- Phone logs: `adb logcat -s chromium`
- Because Vite's HMR works over the reversed port, edits on the PC reload on the phone.
- ELiDDI keeps the diary in `localStorage` on the phone. Clearing it for a fresh run means clearing site data for `localhost` in Chrome, or using DevTools > Application.

## Cleanup

```bash
adb reverse --remove tcp:5173
adb forward --remove tcp:9222
```

Stop the dev server too. On Windows, killing `npx vite` can leave the vite process orphaned; kill it by command line (see the project memory note on dev-server cleanup).

## Troubleshooting

| Symptom                                           | Fix                                                                                                  |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `unauthorized` in `adb devices`                   | Accept the prompt on the phone, or `adb kill-server && adb start-server`                             |
| Phone shows "site can't be reached"               | Dev server not running, or `adb reverse` not set (re-run it; it is lost when the cable is unplugged) |
| Port 5173 busy and Vite picks another port        | Reverse that port instead, or stop the other process                                                 |
| `adb shell pm list packages` fails with `user 11` | Add `--user 0` or `--user current`                                                                   |
| `chrome://inspect` lists nothing                  | Chrome must be open on the phone; check `adb shell cat /proc/net/unix \| grep devtools_remote`       |

---

# iPad testing (Windows PC)

Verified 2026-12-07 (iPadOS 27.2.1, Windows 11). The page loads on the iPad over the LAN and the adapter lists it. Chrome's `chrome://inspect` **inspect** button did not open DevTools, but attaching over the websocket works (see "Attach without the inspect button"). The first location's router blocked the iPad from reaching the PC, so this needs a network that allows client-to-client traffic.

## Why it differs from Android

- iOS has no `adb reverse`. The iPad reaches the dev server over the network, so the PC and iPad must be on the same Wi-Fi with client-to-client traffic allowed.
- `http://<PC LAN IP>:5173` is not a secure context, so HTTPS-only features (service workers and similar) will not work. The diary and `localStorage` should.
- Over plain HTTP `crypto.randomUUID()` does not exist, which used to stop every component rendering (`TypeError: crypto.randomUUID is not a function`). Fixed in #329 with a `getRandomValues` fallback; if you see that error again on a device, check the fallback is still in `src/components/propsRegistry.js`.
- Safari Web Inspector only works from Safari on a Mac. On Windows the route is `remotedebug-ios-webkit-adapter` plus `ios-webkit-debug-proxy`, which shows the iPad's Safari pages in Chrome's `chrome://inspect`. It is community software and may be flaky on current iOS.

## Already set up on this PC (no need to redo)

- Apple Devices app (Microsoft Store) is installed, with the iPad USB driver.
- scoop is installed, with the `extras` bucket and `ios-webkit-debug-proxy` 1.9.1 (`~/scoop/shims/ios_webkit_debug_proxy.exe`). A new terminal sees it on `PATH`; an already-open one needs `export PATH="$PATH:$HOME/scoop/shims"` (bash) or `$env:Path = "$env:USERPROFILE\scoop\shims;$env:Path"` (PowerShell).
- The adapter itself runs through `npx`, so nothing is added to `package.json`. Run it from a folder outside the repo.

## Steps to resume

1. **iPad, once:** connect by USB, unlock, tap **Trust**. Settings > Apps > Safari > Advanced > turn on **Web Inspector** (older iPadOS: Settings > Safari > Advanced).
2. **PC:** find the Wi-Fi IP (`ipconfig`; it was `192.168.1.198` at the first location and will differ elsewhere).
3. **PC:** start the dev server exposed on the LAN. Vite options go after a second `--`:
   ```bash
   npm run dev:local -- -- --host
   ```
   If Windows asks, allow Node on **private** networks.
4. **PC, check from the LAN:** `curl http://<PC LAN IP>:5173/` should return 200.
5. **iPad:** open `http://<PC LAN IP>:5173/` in Safari and keep that tab in the foreground. If it won't load, the network is blocking client-to-client traffic (this happened at the first location), so try another network or a phone hotspot.
6. **PC:** start the adapter from a folder outside the repo:
   ```bash
   npx --yes remotedebug-ios-webkit-adapter --port 9000
   ```
   Check `curl http://localhost:9000/json` lists the iPad's Safari page (it returned `[]` last time, before the iPad was ready).
7. **PC, Chrome:** open `chrome://inspect/#devices`, add `localhost:9000` under _Configure..._, and click **inspect** on the ELiDDI page. This did not work on 2026-12-07 (the adapter points at an old hosted DevTools frontend); use the next section instead.

## Attach without the inspect button

The adapter speaks the Chrome DevTools Protocol, so a script (or Claude) can connect directly. Node 22+ has a global `WebSocket`, so no packages are needed. Save as `probe.mjs` outside the repo and run `node probe.mjs`:

```js
const list = await (await fetch('http://localhost:9000/json')).json();
const page = list.find((p) => p.url.includes(':5173'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === 'Runtime.consoleAPICalled')
    console.log(
      'console.' + m.params.type,
      m.params.args.map((a) => a.value ?? a.description).join(' ')
    );
  else if (m.method === 'Runtime.exceptionThrown')
    console.log('exception', JSON.stringify(m.params.exceptionDetails).slice(0, 300));
};
await new Promise((r) => (ws.onopen = r));
await send('Runtime.enable'); // streams console output and exceptions
console.log(
  JSON.stringify(await send('Runtime.evaluate', { expression: 'innerWidth', returnByValue: true }))
);
setTimeout(() => process.exit(0), 3000);
```

Verified: `Runtime.enable` and `Runtime.evaluate` work (ran code in the page and read viewport 820x1094 at dpr 2, `isSecureContext: false`, `localStorage` key `state`). The page's user agent reports as desktop Safari ("Macintosh"), which is normal for iPadOS. Other CDP domains (DOM, Network, Page) are only partly translated, so expect gaps. The websocket URL contains the device id, so re-read `/json` each run rather than hardcoding it.

## If the page list stays empty

- Make sure the iPad is unlocked, trusted, and has the page open in Safari (not a Home Screen web app or private tab).
- Make sure the Apple Devices app is running or has been opened once, so the iPad is visible over USB.
- Check the adapter's output for `ios_webkit_debug_proxy.exe not found` (a `PATH` problem; see above).

## Cleanup

Stop the dev server and the adapter. On Windows, stop the process rather than only the wrapper, so nothing is orphaned (see the project memory note on dev-server cleanup).
