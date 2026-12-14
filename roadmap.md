# Documentation update

# Weekly portfolio summary

- [x] Add a Pro-and-above dashboard summary backed by saved activity and market snapshots.
- [x] Connect NVIDIA NIM with the owner's key and an open-source model.
- [x] Add secure persistence, entitlement checks, and focused tests.
- [x] Apply, deploy, and verify with a signed-in account (checked with a temporary Pro test user).
- [x] Add model effort, custom model, and model status to preferences, with graceful handling when a model is down.

- [x] Verify current feature, refresh, report, and cache behavior against source.
- [x] Correct repository setup, architecture, migration, deployment, and API guides.
- [x] Align in-app documentation and search descriptions with verified behavior.
- [x] Check documentation formatting, links, and search navigation.

# Selected security fixes

- [x] Fix selected application findings and add regression tests (14 tests passed).
- [ ] Apply and verify five selected portfolio, alert, sharing, and stock-limit findings (backend is running again; waiting on the owner's go-ahead because the rules change access for existing accounts; SQL is saved in db/pending).
- [ ] Deploy and verify the remaining changed security functions with signed-in accounts (waiting on the same go-ahead).
- [x] Verify source changes and update only selected finding statuses (seven fixed in code, five public-data findings classified as not applicable).
