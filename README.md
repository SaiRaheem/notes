# ResourceVault

ResourceVault is a personal resource library for saving websites, scripts, notes, guides, videos, books, and other useful resources.

## Start locally

Requirements: Node.js 20.9 or later.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). No account, database, API keys, or environment setup is required.

## Saving and managing resources

Add a resource, choose its type, and give it a name. URL and other fields are optional. Resources, categories, favourites, progress, collections, and theme preference are saved in this browser using local storage. Search, filters, library navigation, editing, archiving, deleting, attachments, and JSON backup/import are available in the interface.

Data is local to this browser profile and device. It does not sync to other browsers or devices and can be lost if browser site data is cleared. Export a JSON backup regularly. Attachments are stored in the browser with a 1 MB per-file limit.

## Build and deploy

```bash
npm run build
npm start
```

The app can be deployed as a static Next.js/Vercel project. Since data is browser-local, deploying does not transfer or back up a user's library.
