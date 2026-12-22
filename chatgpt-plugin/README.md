# CarLog for ChatGPT

The package OpenAI lists. The server behind it is `apps/api/src/mcp`.

| File | Purpose |
| --- | --- |
| `plugin.json` | Listing texts and the five positive and three negative review cases |
| `mcp.json` | Server address and sign-in; the client id is filled in by the build script |
| `demo-car.json` | Sample car for the reviewer account; the review cases expect its numbers |

## Launch

1. In only-tools-core run `terraform -chdir=infra/main apply`. It creates the `carlog-chatgpt` sign-in client.
2. Here run `./scripts/deploy.sh`.
3. In ChatGPT turn on developer mode and add a custom MCP server: `https://carlog.onlytools.click/mcp`, OAuth, with the client id from `terraform -chdir=infra/main output chatgpt_client_id` and no secret.
4. Copy the callback URL ChatGPT shows into `carlog_chatgpt_callback_urls` in only-tools-core and apply again. Sign in and try the review cases.
5. Create a separate Only Tools account for the reviewer, with a password and no Google sign-in, and import `demo-car.json` into it from the garage.
6. Build the ZIP with `./scripts/build-chatgpt-plugin.sh` and upload it at the OpenAI plugin submission page. Enter the reviewer account there, never in this folder.
7. Put the domain token the page gives into `openai_apps_challenge` and run `./scripts/deploy.sh` once more. If the page shows a different callback URL, add it as in step 4.

Check after step 2 that `curl -i -X POST https://carlog.onlytools.click/mcp` answers 401 with a `WWW-Authenticate` header. If AWS renames that header, ChatGPT can still find the sign-in through `/.well-known/oauth-protected-resource`.
