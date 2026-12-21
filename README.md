# Billing admin

Control portal for client copies of the billing app. Each shop keeps its own folder and database. This app is the one you keep.

From here you can see which shops are online, pause a shop or turn individual pages off, issue license keys, reset a shop user's password, manage admins, and answer support tickets with live notifications.

All data is stored in MongoDB (`MONGODB_URI` in `backend/.env` is required).

## Run

```bash
cd backend
cp .env.example .env
npm install
npm start
```

```bash
cd frontend
npm install
npm run dev
```

Admin UI: http://localhost:5174 (API on port 4100)

On an empty database, the first admin is created from `ADMIN_USERNAME` / `ADMIN_PASSWORD` in `backend/.env`. Add more admins from the **Admins** page.

## Add a shop

Open **Clients → Add client** and enter the shop's `billing-software` folder. A license key is created and written into that folder's `backend/.env` as:

```
CONTROL_API_URL=http://YOUR-ADMIN-SERVER:4100/api
CLIENT_ID=the-client-id
LICENSE_KEY=generated-key
```

**New key** replaces it the same way; the shop backend picks it up without a restart.

Tickets raised in the shop's Support page appear under **Support**. Replies and closing a ticket show up in the shop app within a few seconds.
