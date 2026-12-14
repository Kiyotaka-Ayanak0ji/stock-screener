# Pending selected security changes

This SQL has not been applied. It was prepared while the backend was paused, and the backend is running again. The weekly summary tables that were kept here have been applied and removed from this directory. Existing records are not changed by this migration.

After the owner approves resuming the backend, verify the current policies and plan mapping, apply the SQL through the managed migration tool, and test both eligible and ineligible accounts. Do not include this directory in the local migration runner until those checks pass.

The proposed rules cover Premium portfolio reads and writes, Premium shared-watchlist creation and edits, saved price-alert entitlement, and stock-count limits on both watchlist creation and updates. Existing owner deletion rights remain available.

The alert delivery path now checks entitlement independently of saved preferences. That change could not be deployed while the backend was paused. Both delivery and persistence protections must be verified before closing the price-alert finding.
