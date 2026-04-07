# Finance App (LAN Deployment)

This app runs with Next.js on port `3001`.

Desktop browser notifications require a secure context:
- Works on `http://localhost`
- Does not work on `http://SERVER_IP`
- Works on `https://SERVER_IP` or `https://your-lan-domain` with a trusted certificate

## Telegram Bot Notifications (No HTTPS requirement for browser)

If you skip HTTPS/Caddy for LAN, you can still deliver push-style notifications through Telegram.

### Step 1 - Create Telegram bot

1. Open Telegram and talk to `@BotFather`.
2. Run `/newbot`.
3. Choose bot name and username.
4. Copy the bot token.

Set token in env:

```env
TELEGRAM_BOT_TOKEN=123456:ABCDEF...
```

### Step 2 - Make users discoverable by the bot

Each user must open your bot and send `/start` once.

Then on server run:

```powershell
npm run telegram:updates
```

This prints discovered chats and `chat_id` values.

### Step 3 - Link each app user to Telegram

In app:
1. Go to `Utilisateurs`
2. Edit user
3. Fill `Telegram Chat ID`
4. Enable `Activer les notifications Telegram`
5. Save

### Step 4 - Apply DB migration and regenerate Prisma client

```powershell
npx prisma migrate deploy
npx prisma generate
```

### Step 5 - Restart app

```powershell
npm run build
npm run start:lan
```

After this, notifications created by the app are stored in-app and also sent to Telegram for users with Telegram enabled.

## 1) Configure production env

Edit `.env.production`:

```env
NODE_ENV=production
PORT=3001
HOSTNAME=0.0.0.0
AUTH_URL=https://SERVER_IP_OR_DNS
NEXTAUTH_URL=https://SERVER_IP_OR_DNS
AUTH_SECRET=diz
AUTH_TRUST_HOST=true
PROOF_UPLOAD_DIR=C:\\Users\\HP\\compta\\public\\uploads\\proofs
```

Important:
- `AUTH_URL` and `NEXTAUTH_URL` must match the URL users open in browser.
- Use HTTPS URL.
- `PROOF_UPLOAD_DIR` should point to a stable writable directory on the server.

## 2) Build and start app

```powershell
npm install
npm run build
npm run start:lan
```

The app listens on `0.0.0.0:3001`.

## 3) Enable HTTPS for LAN with Caddy

Use `deploy/caddy/Caddyfile.lan` and replace the IP/domain:

```caddy
https://192.168.1.20 {
    tls internal
    encode zstd gzip
    reverse_proxy 127.0.0.1:3001
}
```

Run Caddy:

```powershell
caddy run --config deploy/caddy/Caddyfile.lan
```

Open firewall for HTTPS:

```powershell
New-NetFirewallRule -DisplayName "Finance App HTTPS" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 443
```

## 4) Trust Caddy local CA on each client PC

For `tls internal`, each client must trust Caddy root certificate.

On server, find one of:
- `%AppData%\Caddy\pki\authorities\local\root.crt`
- `%ProgramData%\Caddy\pki\authorities\local\root.crt`

Install `root.crt` into each client machine:
- `Trusted Root Certification Authorities` (Local Machine)

Then browse:
- `https://SERVER_IP_OR_DNS`

## 5) Browser notification permission

If notifications were previously blocked:
1. Open site settings for your app URL
2. Reset permissions
3. Set `Notifications` to `Allow`

## 6) Recommended LAN DNS option

Using a local name (example `compta.lan`) is cleaner than raw IP:
- Map `compta.lan` to server IP in local DNS (or hosts files)
- Use `https://compta.lan` in:
  - Caddyfile site address
  - `.env.production` (`AUTH_URL`, `NEXTAUTH_URL`)
