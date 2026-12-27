# QA Pulse Dashboard

A real Odoo addon module (not a file overlay, unlike the banking/OTT/RAG
projects' prebuilt-image apps) -- Odoo's own module system is built
exactly for this kind of additive customization, via the `addons`
folder already mounted into the container by `docker-compose.yml`.

What it adds:
- **A refreshed brand color** (plum/wine, `#7c3a52`) via
  `static/src/scss/primary_variables.scss`, overriding
  `$o-community-color`/`$o-brand-primary`/`$o-action`/`$o-navbar-background`.
  Confirmed live against the `odoo/odoo` 20.0 branch: the
  `web._assets_primary_variables` bundle runs the `web` module's own
  `primary_variables.scss` *and* every `*.variables.scss` file (e.g.
  `navbar.variables.scss`, which derives `$o-navbar-background` from
  `$o-brand-odoo`) before any dependent module's contribution, so a
  `!default` override here is silently ignored -- a derived variable is
  concretized to the stock value before this file ever runs, and isn't a
  live binding, so it has to be reassigned a second time, directly,
  rather than only overriding what it's derived from. Plain
  (non-`!default`) assignment is what actually wins here, since this
  file genuinely does load after the stock one.
- **A read-only "QA Pulse" dashboard** (`models/qa_pulse_dashboard.py`):
  live counts of open CRM leads, this month's sales orders, unpaid
  customer invoices, and out-of-stock products. Non-stored, computed
  fields on a single pre-created record -- nothing to seed or clean up,
  and no existing view, model, or security rule is touched, so it can't
  affect any standard screen the QA automation suite already covers.

Also note: `ir.model.access.csv` was renamed `ir.access.csv` in this
Odoo version, merging the old `ir.model.access` + `ir.rule` into one
model with an `operation` column (`crud`/`cru`/`r`/...) instead of four
boolean `perm_*` columns -- confirmed against `addons/crm/security/ir.access.csv`
and `addons/board/security/ir.access.csv` on the 20.0 branch.

## Install / update

The container already mounts `./addons` at `/mnt/extra-addons`, so no
image rebuild is needed -- restart or run an update after adding/changing
files:

```sh
docker exec odoo20-app odoo -c /etc/odoo/odoo.conf -d odoo_qa -u qa_pulse_dashboard --stop-after-init
docker restart odoo20-app
```
