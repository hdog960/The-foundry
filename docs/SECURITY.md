# Security and ownership

Discovery reads committed regular blobs. It ignores symlinks, gitlinks, sensitive filenames and unsafe path components, disables lazy network fetch and filesystem monitor hooks, and isolates Git routing environment variables. Use a trusted Git installation, a checkout you created, and trusted local Git metadata and object storage. Never import an unknown repository's .git directory as a trusted checkout.

Discovery never evaluates discovered commands or imports game code. The toolkit's test command runs only this toolkit's reviewed suites. The output includes project paths and identifiers. Restricted projects require restricted handling of reports. Secret-pattern checks are partial and suppress values. A human-supplied adapter or mission is already input to the report: keep credentials, customer information and player saves out of it.

Compare protected assets against an independently reviewed manifest. Node VM contexts are not isolation boundaries for untrusted games. Future browser or process runners require reviewed launch recipes, bounded time and resource use, disposable storage, loopback origin controls and explicit game-specific permission. The reviewed FoldFarer replay runs only the allowlisted committed browser assets at its two exact revisions. See BROWSER_REPLAY.md for the runner boundary.

Resume compares raw tracked bytes and Git index entries, rejects untracked nonignored files, and requires a matching public remote branch. Ignored outputs such as node_modules are outside that proof. Use a fresh checkout and a locked install for qualification. Filters, symlinks, submodules, rewritten line endings, sensitive tracked entries and blobs over 32 MiB can make resume fail conservatively. Assignment owner is a human-declared role. Confirm session identity and responsibility separately. Remote equality is a point-in-time observation; a later push must use normal branch protection.

All portfolio snapshots were read-only. No game CI, deployment, commerce, player save, signing key or payment service was used.
