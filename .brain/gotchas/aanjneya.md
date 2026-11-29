- **Issue**: `next build` (Turbopack) in Next.js 16.4.5 panics on `globals.css` (`PostCssTransformedAsset::process failed`, `node process exited before we could connect to it with exit status: 0`) on Node v26.13.1.
  **Fix**: Use `"build": "next build --webpack"` in `frontend/package.json` and ensure `npm --prefix frontend ci` is run after pulling `frontend/`.

- **Issue**: `next dev` (Next.js 16 default Turbopack) panics on PostCSS (`PostCssTransformedAsset -> creating new process`) returning HTTP 500. **Fix**: Use `next dev --webpack` (updated in `frontend/package.json`).
- **Issue**: `frontend/src/lib/api.ts` defaulted to `localhost:3000` and discarded valid FastAPI responses whenever the backend returned `mocked: true`. **Fix**: Default to `http://localhost:8000` and only fall back to frontend fixtures on `?mock=1` or when `result.response.data` is missing.
