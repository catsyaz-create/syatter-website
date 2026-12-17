# Wedding Photography Studio Website

A minimalist site for a wedding photographer, with:

- **Public website** with its own page for each section: Home (`/`), Portfolio (`/portfolio`), About (`/about`), Packages (`/packages`), Availability and booking (`/book`) and Contact (`/contact`). Pages fade smoothly into each other; each story in the portfolio has its own link (`/portfolio?p=…`).
- **Daily booking limit** (5 by default, change it in Settings → "Maximum bookings per day"). A date takes that many **accepted** bookings; then the website shows it as **Full** and refuses new requests. Days with some bookings show "n left". New website requests don't use a slot until you accept them.
- **Admin panel** (`/admin`), where you can:
  - see an overview, a month calendar and what needs attention
  - edit any booking (date, status, contact details, venue, package, price, deposit, private notes), with a warning as you type when the date is full or blocked
  - block dates for holidays or bookings made elsewhere
  - manage the gallery: create projects, upload photos (resized in the browser), reorder them, set a cover, publish or unpublish
  - change site settings (studio name, about text, contact details, WhatsApp, packages, add-ons, terms, footer line) and the admin password

## Where things are

- `public/pages/_layout.html`: the menu and footer shared by every page.
- `public/pages/*.html`: one file per page (home, portfolio, about, packages, book, contact).
- `public/css/style.css`: all website styles, including the soft gradients, animations and page transitions.
- `public/js/site.js`: website behaviour (packages, portfolio, calendar, booking form).

## Brand (SYATTER brand sheet)

- Colours: Off White `#F3F2ED` (background, ~70%), Charcoal `#333330` (text, ~20%), Fujifilm Green `#5F6F5A` (accent only, ~5%), Stone Grey `#B7B4AC` (~5%). Set at the top of `public/css/style.css`.
- Type: Jost (geometric sans-serif), uppercase headings with wide letter spacing. No script fonts.
- Logo files in `public/img/` were made from your originals with the background removed. They are not recoloured or stretched. To swap them, replace `syatter-logo.png` (full logo), `syatter-mark.png` (the S mark) and `favicon.png`.
- Packages: each package has a **group** written as `Category · Option`, e.g. `Photo · 1 photographer`. The website makes one tab per category (Photo / Video / Private event) and one sub-tab per option. Tick **Highlight** to give a package the green top line.
- The booking form asks for a WhatsApp number (required); email is optional.
- **Finance:** this replaces the SYATTER spreadsheet.
  - Every booking has an event type, time, service, total, deposit, balance, a "balance paid" switch and a payment status.
  - Accepting a request moves it into **future revenue**. Once the wedding date passes it is marked completed automatically, and its amount moves to **earned**.
  - A monthly summary (like the Ringkasan sheet) shows events, revenue, deposits, cash collected, outstanding balances, expenses and profit.
  - It also lists balances still to collect, with a reminder before each wedding (14 days by default), and has an expense tracker.
  - **Import from Excel** reads the Tempahan sheet. **Export CSV** gives you a file to open in Excel.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing to install with npm.

```bash
node server.js
```

Open http://localhost:3000. For the admin panel, open http://localhost:3000/admin. The first time you visit it, it asks you to create the admin password.

All data lives in `data/`: `db.json` and `uploads/`. **Back up this folder.**

## Put it online (Render)

The site needs a Node server (for bookings, the calendar and the admin), so it can't run on GitHub Pages. `render.yaml` sets it up on [Render](https://render.com):

1. Sign up at render.com with your GitHub account.
2. **New → Blueprint**, pick the `syatter-website` repo, and confirm.
3. When asked for **ADMIN_PASSWORD**, type the admin password you want (at least 8 characters).
4. Wait for the deploy to finish, open the `…onrender.com` address, and log in at `/admin`.

What the file sets up:
- A paid "Starter" instance with a 1 GB **persistent disk** at `/var/data`, which holds your bookings, settings and photos. Without the disk, everything would be lost on each redeploy.
- **Automatic updates:** every `git push` to `main` redeploys the site. Your data on the disk is kept.
- `NODE_ENV=production`: the login cookie is HTTPS-only, and the "set your password" screen is off, so a stranger can't claim the admin.
- `TRUST_PROXY=1`: wrong-password lockouts apply per visitor, not to everyone at once.

ADMIN_PASSWORD only sets the **first** password. After that, change it in Admin → Settings. Your own domain (e.g. syatter.com) can be added in Render → Settings → Custom Domains.

To run it on another Node host: start command `node server.js`, `PORT` from the host, and `DATA_DIR` on a persistent volume, plus the same three settings.
