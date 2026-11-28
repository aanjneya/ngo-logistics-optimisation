- **Issue**: `next build` (Turbopack) in Next.js 16.4.5 panics on `globals.css` (`PostCssTransformedAsset::process failed`, `node process exited before we could connect to it with exit status: 0`) on Node v26.13.1.
  **Fix**: Use `"build": "next build --webpack"` in `frontend/package.json` and ensure `npm --prefix frontend ci` is run after pulling `frontend/`.
