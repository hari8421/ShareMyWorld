# FamConnect Preview Run Doc

## Reproduce uncommitted artifacts

No special env files needed — the app uses only SQLite (in-project `data/` dir) and local file uploads (`uploads/` dir).

Dependencies are already installed in `famconnect/node_modules/`. To reproduce from a fresh checkout:

```bash
cd famconnect && npm install && npm run build
```

## Run the server

Build and start the Next.js production server on port 3000:

```bash
cd famconnect && npm run build && npx next start -p 3000
```

On macOS, to detach and keep alive across sessions, use `screen`:

```bash
screen -dmS famconnect bash -c 'cd famconnect && node node_modules/.bin/next start -p 3000 > /path/to/logfile 2>&1'
```

Kill with `screen -S famconnect -X quit`.

The Socket.io server (for real-time messaging/calls) runs separately on port 3001:

```bash
cd famconnect && npx tsx src/server/socket.ts
```
