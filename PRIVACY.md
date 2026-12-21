# SpecCheck privacy policy

_Last updated: 21 December 2026_

SpecCheck is an Atlassian Forge app for Jira. It runs entirely on Atlassian's infrastructure ("Runs on Atlassian"). It has no servers of its own and sends no data outside Atlassian.

## What SpecCheck stores

SpecCheck keeps the following in Forge storage, which Atlassian hosts for each app installation:

- **Spec limits** for each Jira space: test names, low and high limits, and units.
- **Check summaries** for each checked test log: when it was checked, how many measurements passed or failed per test, and which board IDs failed.

SpecCheck does **not** store user account IDs, names, email addresses or any other personal data. It does not keep the full text of test logs.

## What SpecCheck writes to Jira

When you click **Create Jira tickets**, or attach a CSV test log to a ticket, SpecCheck creates Jira tickets for failed measurements and may add a comment with the results. These tickets and comments are stored in your Jira site like any other Jira content.

## Who can see the data

Only users of the Jira site where SpecCheck is installed can see it. The SpecCheck tab and the ticket button act with the current user's Jira permissions. The Rovo agent checks that a user can see a Jira space before it shows that space's statistics.

## Deleting data

Uninstalling SpecCheck from your site deletes its Forge storage, following Atlassian's data retention rules for Forge apps. Jira tickets and comments that SpecCheck created remain in Jira until you delete them.

## Contact

Questions about this policy: see the support contact on the app's installation page.
