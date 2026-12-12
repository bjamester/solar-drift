# Agent Rules

- Do not run `git commit` commands.
- Do not add tests.
- Follow clean code principles.
- Write readable and maintainable code.
- Avoid unnecessary complexity.
- Write modular and reusable code.
- Use appropriate names for variables, functions, and classes.
- Follow the coding style guide.

- Keep the simulation layer independent of the DOM and Three.js; route UI changes through `main.ts`.
- Avoid allocating objects in per-frame code; reuse scratch vectors and other temporary objects.
- Keep user-facing UI text and console error messages in Hungarian.
- When changing UI or controls, update the help panel and the relevant README instructions.
- Run `npm run build` after source-code changes.
- Skip docs folder.
