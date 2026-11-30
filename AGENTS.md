<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## SAMA-TRADE
- Graph algorithms live in `src/lib/dijkstra.ts` (pure, no app imports); business weighting in `src/lib/routing.ts`. Why: the map must display exactly the weights the algorithm ran on.
- Demo data lives in `src/data/network.ts`; road polylines in `src/data/road-geometries.json`, imported only from `src/components/map/` (lazy, client-only). Why: keeps Leaflet and geometry out of the server bundle.
- Road geometry is pre-fetched, never requested at runtime. Why: the demo must not depend on an external routing service.
- Leaflet line and marker colours come from CSS classes in `src/styles.css`, not inline colours. Why: design tokens stay the single source.
