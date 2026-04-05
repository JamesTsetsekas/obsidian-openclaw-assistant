# Obsidian OpenClaw Assistant

An Obsidian plugin that sends selected note text to an OpenClaw-compatible HTTP endpoint for fast AI actions inside your vault.

## What it does

The plugin adds commands for:

- Summarize selection with OpenClaw
- Extract tasks from selection with OpenClaw
- Rewrite selection with OpenClaw
- Run a configurable default action from the ribbon or command palette

You can select text in any markdown note, run a command, and insert the response directly back into the note.

## Why I built it

I wanted a lightweight way to connect my Obsidian notes to an AI agent workflow without leaving the editor. The plugin keeps the experience simple: grab the current selection, send it to an endpoint, and insert the result back into the note.

## Example use cases

- Summarize meeting notes into clean bullets
- Turn messy notes into actionable markdown tasks
- Rewrite rough ideas into clearer markdown
- Connect a personal knowledge base to a local or remote AI assistant

## Settings

- **Endpoint URL**: HTTP endpoint that accepts JSON input and returns AI output
- **API token**: optional bearer token
- **Default action**: summarize, extract tasks, or rewrite
- **Insert mode**: replace selection or append below
- **Use full note when no selection exists**: send the full note if nothing is selected

## Expected request format

The plugin sends a POST request like this:

```json
{
  "action": "summarize",
  "prompt": "Summarize the following markdown note selection...",
  "source": "obsidian-openclaw-assistant"
}
```

The endpoint can return:

- a plain string
- `{ "output": "..." }`
- `{ "text": "..." }`
- `{ "messages": [{ "content": "..." }] }`

## Development

```bash
npm install
npm run build
```

For watch mode:

```bash
npm run dev
```

## Install locally in Obsidian

Copy these files into your vault plugin folder:

```bash
manifest.json
main.js
versions.json
```

Then enable **OpenClaw Assistant** in Obsidian community plugins.

## Notes

This is an MVP built to make AI-assisted note workflows faster inside Obsidian. The endpoint is intentionally generic, so it can work with OpenClaw or any similar HTTP service.
