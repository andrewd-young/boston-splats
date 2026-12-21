# Boston Unbuilt

Build a photorealistic, explorable, procedurally generated Boston at walking height. Keep the viewer alone in the scene. Start with the user's current milestone and finish it before expanding scope.

## Project conventions

- Use strict TypeScript and Three.js for the browser app. Keep HTML minimal, CSS limited to the viewport and essential states, and shaders in dedicated source files. Keep controls unobtrusive. No committed build outputs.
- Generate visible content from code, seed and structured geographic inputs. Keep data provenance, licenses and attribution intact. Use real-world references for proportion. Distinguish observed geography from inference.
- Keep geographic identity, procedural generation and rendering separate. Use local meters, stable entity IDs, deterministic feature seeds and a shared grade. Put local character in data. Prefer TypeScript for new asset generation. Keep other languages where they provide clear value.
- Favor meshes for solid surfaces, procedural materials for surface detail and oriented Gaussians for organic detail when useful. Match light, exposure, contact, motion and scale across representations.
- Maintain one active rendering path. Remove replaced code and obsolete tooling as you go. Preserve user edits and irreplaceable data. Avoid speculative abstractions and permanent debug UI.

## Working rhythm

Use quick targeted checks while developing. Inspect actual frames after meaningful visual changes. Investigate performance when behavior warrants it and take a short representative measurement at the end of a rendering milestone. Avoid fixed hardware budgets and repetitive benchmark rituals. Run the relevant project checks and production build before handoff. Report what ran and what remains unverified.

Keep setup and run instructions current. Keep replies concise. Do not commit, push or publish unless the user asks.
