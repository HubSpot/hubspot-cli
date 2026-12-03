# Release 8.20.0 [Minor]

Full commit diff can be found [HERE](https://github.com/HubSpot/hubspot-cli/compare/v8.19.0...main)

## Reasoning

This release adds new behavior that is backward compatible. It adds a deprecation warning for `.hsaccount` files and new acknowledgment prompts for legacy app migration. It also includes one bug fix and internal cleanup. No command input or output changes, so this is a minor release.

## To be announced

- `.hsaccount` is deprecated. The CLI now shows a warning that points to `hs account link` and the new linking model.
- Legacy app migration can now require you to acknowledge new installation limits or shared refresh token behavior.

## Notable changes

### New Features

- If a command uses an `.hsaccount` file, the CLI shows a deprecation warning. The warning tells you to run `hs account link`. The `hs account use` hint shows the same notice.
- An unlisted legacy app can have more installs than the limit for migrated apps. In this case, the CLI explains the installation limits that apply after migration. Acknowledge the limits to continue the migration.
- An app can use refresh tokens from more than one user in the same account. In this case, the CLI warns that all users who authorize the app will share one refresh token. Acknowledge the warning to continue the migration.
- If migration is on hold for an app, the CLI shows the app ID. It tells you to contact HubSpot developer support.

### Bug Fixes

- If the server requires an install limit acknowledgment, app migration now asks for it. Before this fix, the migration failed.

### Improvements and Refactoring

- The migrate flow and the init flow share one install limit prompt. The init retry logic is simpler.
- The CLI detects the shared refresh token warning by its warning type. It no longer matches the server error text.
- External dependencies are updated, including `ws`.
