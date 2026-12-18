# PangyaXlab project status

## V5 GitHub Pages release

| Item | State |
|---|---|
| Application build | `971b9caaf43059e830d8f5b4d247e70182552577` |
| Prepared Pages bundle | `ffa04e83a63c9739f958f8fbc39ad53637858b30` |
| Approved Pages source | `publish/v5:/docs` |
| Current Pages source | `main:/docs` |
| Current state | Blocked on Pages settings write permission |
| Existing website | HTTP 200 without authentication |
| V5 release route | HTTP 404 without authentication |
| Pages workflow for `publish/v5` | No run observed |

The GitHub API rejected the Pages source update with HTTP 403
(`Resource not accessible by integration`). GitHub Settings showed a signed-out
session. The Pages source remained `main:/docs`.

Preflight verified that all six existing `main:/docs` files match the prepared
branch byte for byte. The 14 V5 runtime files match the application commit.
The release route adds the project-relative asset base. The build marker
matches the requested commit. No user backup, spreadsheet, archive or game
image was added to the published tree by this release attempt.

- [Existing Pages website](https://zilswe.github.io/pangyaxlab-calculator/)
- [Target V5 URL, pending publication](https://zilswe.github.io/pangyaxlab-calculator/v5/)

Unauthenticated public V5 browser checks and real iPhone acceptance are pending.
