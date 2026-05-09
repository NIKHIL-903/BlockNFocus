# BlockNFocus

A lightweight Chrome extension that helps reduce distractions while working.

BlockNFocus combines:
- a focus timer
- a simple task list
- website blocking



---

# Working

## Focus Sessions

- Start a timed focus session
- Optional prevention of ending sessions early
- Live session status indicator
- Tracks accumulated focus time

---

## Website Blocking

Add distracting websites like:

```text
youtube.com
instagram.com
reddit.com
```

During an active focus session:
- matching websites are redirected
- the user sees a local “Focus Session Active” page

---

## Task List

- Add tasks
- Remove tasks
- Tasks sync using Chrome Sync Storage

---

## Motivational Quotes

The popup fetches random motivational quotes using the API Ninjas quotes API.

---

# Screenshots

## Popup UI

```md
![Setting Up Timer](./assets/icons/Setting%20Up%20Timer.png)
```
```md
![Blocked Sites](./assets/icons/Blocked%20Sites.png)
```
```md
![Task List](./assets/icons/Task%20List.png)
```

```md
![Redirect Page](./assets/icons/Redirect%20Page.png)
```

## Redirect Page

```md
![Redirect Screenshot](./screenshots/redirect.png)
```

---

# Tech Stack

- HTML
- CSS
- Vanilla JavaScript
- Chrome Extension Manifest V3
- Chrome Declarative Net Request API

---

# Folder Structure

```text
BlockNFocus/
├── manifest.json
├── package.json
├── README.md
├── assets/
│   └── icons/
└── src/
    ├── background/
    ├── popup/
    └── redirect/
```

---

# Running Locally

## 1. Clone the repository

```bash
git clone <your-repository-url>
cd BlockNFocus
```

---

## 2. Install dependencies

```bash
npm install
```

---

## 3. Create a `.env` file

```env
API_NINJAS_KEY=your_api_key_here
```

Get a free API key from:

https://api-ninjas.com

---

## 4. Load the extension into Chrome

Open:

```text
chrome://extensions
```

Then:

1. Enable Developer Mode
2. Click “Load unpacked”
3. Select the `BlockNFocus` folder

---

# Permissions Used

| Permission | Purpose |
|---|---|
| `storage` | Save tasks and session data |
| `declarativeNetRequest` | Create blocking rules |
| `declarativeNetRequestWithHostAccess` | Apply rules across websites |
| `<all_urls>` | Allow website matching |


---

# Future Improvements

- dark mode
- streak tracking
- Pomodoro presets
- completed task states
- better blocked-site validation
- daily focus statistics