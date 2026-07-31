# art of loving

yona's personal dev blog. Built on top of the [AstroPaper](https://github.com/satnaing/astro-paper) theme, with a custom admin CMS bolted on so posts can be written and published from a browser instead of a local git workflow.

## Stack

- **Astro** (server output, deployed on Vercel)
- **TailwindCSS** for the public site
- **React + Tiptap** for the admin editor (`/admin`)
- Posts are stored as markdown in `src/data/blog/`; the admin panel commits changes straight to GitHub via the REST API
- Images upload to **Cloudflare R2**
- **Pagefind** for static full-text search

## Project structure

```
/
├── public/               # static assets, admin.css, favicon
├── src/
│   ├── components/
│   │   └── admin/        # admin dashboard, Tiptap editor + extensions
│   ├── data/
│   │   ├── blog/         # posts (markdown)
│   │   └── config/       # home page / socials config, editable from /admin
│   ├── layouts/          # public site layouts
│   ├── pages/
│   │   ├── admin/        # admin UI pages (protected)
│   │   └── api/admin/    # admin API routes (protected)
│   ├── middleware.ts      # gates /admin and /api/admin behind a session cookie
│   └── config.ts          # site-wide settings (title, pagination size, etc.)
└── astro.config.ts
```

## Running locally

```bash
npm install
npm run dev
```

Copy `.env` with the following variables before running the admin panel or building:

```bash
# admin login
ADMIN_PASSWORD=
SESSION_SECRET=

# GitHub (used by the admin panel to commit post changes)
GITHUB_TOKEN=
GITHUB_OWNER=
GITHUB_REPO=
GITHUB_BRANCH=

# Cloudflare R2 (image uploads from the editor)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
R2_PUBLIC_URL=
```

## Commands

| Command              | Action                                             |
| :-------------------- | :-------------------------------------------------- |
| `npm install`          | Install dependencies                                |
| `npm run dev`          | Start local dev server at `localhost:4321`          |
| `npm run build`        | Build the production site to `./dist/`              |
| `npm run preview`      | Preview the production build locally                |
| `npm run format`       | Format code with Prettier                           |
| `npm run lint`         | Lint with ESLint                                    |

## License

Based on [AstroPaper](https://github.com/satnaing/astro-paper), MIT licensed. See [LICENSE](LICENSE).
