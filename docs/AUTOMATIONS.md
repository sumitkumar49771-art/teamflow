# Automations

Open **Workflow Automation** in the sidebar. The main screen has **My Automations** (rules, templates and a simple builder: trigger, conditions, actions), **Templates**, **Execution History** and **Settings**. Pick **Advanced editor** from a rule's menu for the block canvas described below. Every automation is one **trigger** followed by connected blocks.
Click a block in the left list to add it under the selected one, or drag from a dot to connect blocks yourself.
In the simple builder, **Preview** shows what the blocks would do with a sample task (nothing is saved, sent or changed), and you can switch the sample task's priority to see an If / else go the other way. **Test run** saves a draft if the automation is new, then runs the blocks once for real with sample data, and the **Runs** tab to see what every block did.

## Blocks

| Block | What it does |
| --- | --- |
| Task done / Task created | Starts when a task in the project is finished or created. Task done acts once per task. |
| Task moved to Review | Starts when a task is moved into the Review column. |
| Deadline near | Once per task, when its due date is within N days. Finished tasks are skipped. `{{daysLeft}}` is available. |
| All tasks done | Starts when the last open task of the project is marked Done. |
| New project | Starts when you create a project. Keep the automation in one of your other projects: its blocks work on the **new** project (for example, add default tasks). |
| Schedule | Every N minutes, or every day at a time in your own time zone. |
| Webhook | Gives you an address. Another app sends `POST` to it and the data is `{{trigger.body.…}}`. |
| Form submit | Gives you a public form page. Each submit starts the automation (`{{trigger.fields.…}}`). |
| User sign-up | Starts when someone registers. Admins only. |
| Create task / Notify | Creates a task, or sends an in-app notification, for someone on the project. |
| Assign task / Change task status | Work on the task that started the automation. A status change can start other automations (up to 3 levels). |
| Update project status | Sets the project to Planning, In Progress, On Track, Review or Completed. |
| Email | Sends an email (needs the setup below). Up to 5 recipients, 50 emails a day per project. |
| HTTP request | Calls a web address. The answer is `{{http.status}}` and `{{http.body}}` for the next blocks. |
| Save record | Stores a JSON record. Open the block and press "Show saved records" to see them. |
| If / else | Checks a value. Yes continues from the left point, No from the right. |
| Loop | Repeats the blocks on "Each" for every item of a list (up to 50), then continues on "Done". |
| Wait | Pauses that path and continues later (up to 30 days), even across restarts. |

Anywhere a person is chosen you can pick **Project lead** (the project owner) or **Task assignee**, which are looked up when the automation runs.

Values are written with double braces, for example `Review: {{task.title}}`.

## Email setup (optional)

Put **one** of these in `backend/.env` (and in Render's Environment tab):

* SMTP, works on your own computer: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
* Resend (plain HTTPS), use this on Render's free plan, which blocks SMTP ports: `RESEND_API_KEY`, `MAIL_FROM`

Until one is set, automations with an Email block cannot be published.

## Good to know

* **Sleeping servers:** schedules and waits run inside the server. On Render's free plan the server sleeps when idle, so
  nothing runs while it sleeps. On wake-up a missed schedule runs once and waits catch up. To keep it awake, let a free
  uptime checker (for example UptimeRobot) open `https://<your-site>/api/health` every 5 minutes.
* **Safety:** webhook and form addresses are secret links (use "Make a new address" if one leaks). HTTP blocks cannot
  reach private or internal addresses. Set `ALLOW_PRIVATE_HTTP=true` only on your own computer if you need that.
* **History:** runs are kept for 30 days. Deleting an automation also deletes its runs and saved records.
