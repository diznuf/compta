const token = process.env.TELEGRAM_BOT_TOKEN

if (!token) {
  console.error('Missing TELEGRAM_BOT_TOKEN in environment.')
  process.exit(1)
}

const url = `https://api.telegram.org/bot${token}/getUpdates`
const res = await fetch(url)

if (!res.ok) {
  console.error(`Telegram getUpdates failed with status ${res.status}`)
  process.exit(1)
}

const payload = await res.json()
if (!payload?.ok) {
  console.error('Telegram API returned an error:', payload)
  process.exit(1)
}

const chats = new Map()

for (const update of payload.result ?? []) {
  const message = update.message ?? update.edited_message ?? update.channel_post
  const chat = message?.chat
  if (!chat?.id) continue

  const key = String(chat.id)
  if (chats.has(key)) continue

  chats.set(key, {
    chat_id: key,
    type: chat.type ?? '',
    username: chat.username ?? '',
    first_name: chat.first_name ?? '',
    last_name: chat.last_name ?? '',
    title: chat.title ?? ''
  })
}

if (!chats.size) {
  console.log('No chats found yet. Ask users to open the bot and send /start first.')
  process.exit(0)
}

console.log('Telegram chats discovered:')
console.table([...chats.values()])

