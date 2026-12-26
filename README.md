<div align="center">

<img src="icons/icon128.png" width="96" alt="403-Unlocker icon">

# 403-Unlocker

**Check a blocked page for common misconfigurations that let 403s through.**

A Chrome extension (Manifest V3) for security researchers and bug bounty hunters, built for authorized access-control testing.

![Version](https://img.shields.io/badge/version-1.1.0-00c853) ![Manifest](https://img.shields.io/badge/Manifest-V3-blue)

</div>

---

## Executive summary

A `403 Forbidden` response isn't always real protection. Misconfigured proxies, load balancers and web servers often trust the wrong header, the wrong HTTP method or a cleverly encoded path, and let the request through anyway.

403-Unlocker automates that check. Point it at a blocked URL, pick a technique, and it works through hundreds of known bypass patterns, flagging any request that returns something other than the original block.

| Need | What 403-Unlocker gives you |
|---|---|
| Speed | Hundreds of header, method, path and encoding variants tested automatically |
| Signal | A baseline request first, so results are compared against the real block |
| Focus | Successful bypasses highlighted separately from routine failures |
| Record | Exportable results for a report or a retest |

## Product tour

| Target set | Baseline request | Bypass found | Burp Suite settings |
|:---:|:---:|:---:|:---:|
| <img src="screenshots/01-ready.png" width="220" alt="Target URL and technique selected"> | <img src="screenshots/02-baseline.png" width="220" alt="Baseline 403 confirmed"> | <img src="screenshots/03-bypass-found.png" width="220" alt="A header bypass flagged in green"> | <img src="screenshots/04-burp-settings.png" width="220" alt="Burp Suite forwarding settings panel"> |

<sub>Captured against a local demo page that returns 403 for `/admin` and 200 only when the request carries `X-Forwarded-For: 127.0.0.1`. The scan found it, among the hundreds of header values it also correctly rejected. The fourth panel shows the Settings screen used to point matched responses at a Burp Suite listener.</sub>

## How it works

```
Target URL ──► Baseline request (confirm the 403) ──► Run selected technique(s) ──► Compare each result to baseline ──► Flag bypasses
```

| Technique | What it tries |
|---|---|
| Headers | Spoofed-origin headers (`X-Forwarded-For`, `X-Real-IP` and similar) with common internal IPs |
| Methods | Alternate HTTP verbs and method-override headers |
| Paths | Path traversal, trailing characters and case variations |
| Encoding | URL and double-URL encoding, null bytes, and traversal sequences |
| User-Agent | Search-engine and internal-tool user agents |
| All Techniques | Everything above, plus protocol switching and combined header/method tests |

Every result is checked against the page's own baseline status, so a plain `200` isn't called a bypass unless the original request was actually blocked.

## Burp Suite forwarding

Click the **⚙** button in the popup header to open **Settings**:

| Setting | What it does |
|---|---|
| Proxy IP / Proxy Port | Where your Burp Suite proxy listener is bound (default `127.0.0.1:8080`) |
| Send matched responses to Burp | Master toggle for forwarding |
| Forward on response code | Which status code(s) trigger a forward — `200` is checked by default; tick any of `201/204/301/302/307/308` or add your own via **Custom** |

With forwarding enabled, every test request whose response matches one of the selected codes is **replayed** — same URL, method, and headers — through the configured Burp listener, so it lands in Burp's HTTP history for you to inspect, repeat, or pass to other Burp tools. Non-matching requests are unaffected and never touch the proxy.

Under the hood this uses the `chrome.proxy` API: the extension points the browser's proxy at your Burp IP/port only for the instant it fires the one replay request, then restores whatever proxy configuration you had before. It does not route your regular browsing through Burp, and it does nothing unless both the toggle is on and a response matches a selected code.

**Before enabling it:** make sure Burp's proxy listener is actually running on the IP/port you entered — if it isn't, the replay request (and, because the browser-wide proxy is briefly pointed there, any other request in flight at that instant) will fail to connect. Settings are saved locally via `chrome.storage.local` and persist between popup sessions.

## Installation

1. Download or clone this project.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the `403X` folder.
5. Pin the extension. Chrome lists it as **403-Unlocker**; the popup header reads "Shadaw Access" (a cosmetic typo left over from the original build — see Known issues).

## Usage

1. Enter the blocked URL, or click **Use Current Tab URL**.
2. Pick one technique to start, or **All Techniques** for a full pass.
3. Click **Initiate Bypass**.
4. Watch the results panel. A green entry marked **POTENTIAL BYPASS** is worth a manual look.
5. Click **Export Results** to save a copy.

A full scan can send several hundred requests to the target and take a minute or more. Start with one technique before running all of them.

## Permissions and privacy

| Permission | Purpose |
|---|---|
| `<all_urls>`, `activeTab` | Send test requests to the target you choose |
| `webRequest`, `webRequestBlocking` | Declared, not used to modify requests in the current code |
| `storage` | Persists your Burp Suite settings (IP, port, enabled state, forwarded codes) between sessions |
| `proxy` | Lets the extension briefly point the browser's proxy at your Burp listener so a matched request can be replayed through it (see **Burp Suite forwarding** above) |

Test traffic goes to the domain you enter, not to any third party — the one exception is traffic you explicitly opt into forwarding to your own Burp Suite listener via the Settings panel. The popup loads its fonts from Google Fonts.

## Known issues

- A "bypass" is only ever confirmed by status code (plus whether the baseline itself was a 403); a manual check of the actual page content is still the right next step
- Some browsers block the extension from setting certain spoofed headers (`X-Forwarded-For` and similar) directly from a fetch call, so real-world results can differ from a proxy or server that honors them further down the chain
- Chrome's extension name ("403-Unlocker") and the popup's displayed title ("Shadaw Access") don't match
- `webRequest` and `webRequestBlocking` permissions are requested but unused
- Burp forwarding briefly changes the browser's global proxy setting for the duration of a single replay request; if another tab happens to make a request in that same instant, it will also transit the Burp listener. Keep the forwarded code list narrow (default: just `200`) to minimize how often this happens during a scan

## Responsible use

This tool is built for authorized penetration testing and bug bounty work. Test only applications you own or have explicit, written permission to assess, and stay within the scope and rules of any program you're part of. Sending hundreds of requests to a system without permission can be mistaken for an attack.

## Author

**D4RK TIG3R** · [GitHub](https://github.com/D4RKTIG3R) · [Twitter](https://twitter.com/D4RKTIG3R) · [Bugcrowd](https://bugcrowd.com/D4RKTIG3R) · [HackerOne](https://hackerone.com/D4RKTIG3R)
