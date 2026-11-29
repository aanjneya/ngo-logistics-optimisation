# AegisAid NGO Workspace Design System

- **Canvas:** warm stone `#E9E6E1`; white panels with `#D6D3D1` borders and soft, low shadows.
- **Accent:** amber `#F59E0B` for active NGO stock, controls, and own dispatch routes.
- **Risk:** rose/red only for blocked decisions, amber for Buy now, neutral/green for Hold cash. Always show a state label and probability.
- **Typography:** locally bundled Inter; tabular numerals for quantities and costs. Keep labels plain and compact.
- **Layout:** 64px header; desktop columns for NGO stock/controls, corridor map, and simulation/results. Side panels scroll internally on short screens.
- **Perspective:** the selected NGO's own hubs and dispatches are emphasized; partner stock is visibly separate. Corridor outputs are labeled as shared simulations, not organization-specific orders.
- **Data:** demo NGO names and stock are illustrative. Never invent contact details. Show when contacts are absent from the API.
- **Motion:** subtle transitions under 300ms and respect reduced-motion preferences.
