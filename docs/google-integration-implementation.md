# Gmail and Google Drive integration plan

Status: specification only. NOT deployed. Director approved planning, not production access.

## Architecture
- Website server implements Google OAuth authorization code flow with PKCE, state and strict redirect URI.
- Store refresh tokens encrypted server-side, never in browser, repository, logs or task outputs.
- ChatGPT Gmail and Drive connections do not transfer credentials to the website.
- Start read-only with minimal scopes and explicitly authorized mailbox and Drive files.
- Enforce access per user, employee role, folder and task on server. Deny by default.
- Alice coordinates; Putri accesses assigned legal files; Maya only marketing; Ayu only authorized finance; Amara manages integration. Director approves external actions.
- Keep sending email, editing, sharing and deleting files disabled until separately approved.
- Audit connection, reads, denials and approvals without storing sensitive contents.

## Implementation tasks
1. Configure Google Cloud OAuth client, consent screen and verified redirect URI for the production domain.
2. Configure hosting secrets for client credentials and encryption key.
3. Add server-only connect, callback, status and disconnect endpoints.
4. Implement Google Drive and Gmail read-only APIs with authorization, pagination and rate limits.
5. Add role permissions, audit logs, revoke access, and failure handling.
6. Test OAuth CSRF/state replay, PKCE, expired tokens, unauthorized access, and disconnection.
7. Test with non-sensitive staging data, review Google API verification requirements, and obtain separate Director approval before deployment.

## Important
This document is not working integration code. GitHub commits and pull requests do not automatically publish the ChatGPT Sites deployment. Do not claim production integration is live until the actual site has been deployed and end-to-end tested.
