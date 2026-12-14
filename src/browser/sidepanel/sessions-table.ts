import { formatNumber, getLocale, t } from "../i18n/index.js"
import type { SessionSummary } from "../sessions/session-store.js"
import type { SessionAction } from "./sessions-channel.js"
import { type createSessionsPreview, domainLabel, sessionTitle } from "./sessions-preview.js"

const paths = {
  search: "M11 6a5 5 0 1 1-10 0 5 5 0 0 1 10 0Zm-1.5 3.5 4.5 4.5",
  filter: "M1 3h13M3.5 7.5h8M6 12h3",
  lock: "M3 6h9v7.5H3Zm1.5 0V4a3 3 0 0 1 6 0v2m-3 3v1.5",
  sort: "M7.5 1v13m-4-4 4 4 4-4",
  chevron: "m4.5 6 3 3 3-3",
  conversation: "M2 2.5h11v8H7l-3.5 2v-2H2Zm3 3h5m-5 2h3",
  resume: "M3.5 2 13 7.5 3.5 13Z",
  fork: "M5 3a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm9 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-4.5 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 5v2.5h9V5M7.5 7.5V10",
  tree: "M5.5 1h4v3h-4ZM1 10h4v3H1Zm9 0h4v3h-4ZM7.5 4v3M3 10V7h9v3",
  delete: "M1 3.5h13m-9 0V1.2h5v2.3m-7 0 .7 10h7.6l.7-10M6 6v5m3-5v5",
}

function icon(name: keyof typeof paths): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
  svg.setAttribute("class", "radix-icon")
  svg.setAttribute("viewBox", "0 0 15 15")
  svg.setAttribute("aria-hidden", "true")
  const path = document.createElementNS(svg.namespaceURI, "path")
  path.setAttribute("d", paths[name])
  svg.append(path)
  return svg
}

function create<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = "") {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}

function button(text: string, className = ""): HTMLButtonElement {
  const node = create("button", text, className)
  node.type = "button"
  return node
}

type Action = SessionAction["action"]
type Domain = SessionSummary["domain"]

export function createSessionsTable(
  shell: HTMLElement,
  preview: ReturnType<typeof createSessionsPreview>,
  act: (session: SessionSummary, action: Action) => void,
) {
  const locale = getLocale()
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "short" })
  const times = new Intl.DateTimeFormat(locale, { timeStyle: "short" })
  const states = {
    current: t("Current"),
    saved: t("Saved"),
    interrupted: t("Interrupted"),
    "in-use": t("In use"),
  }
  const actions = {
    resume: t("Resume"),
    fork: t("Fork"),
    tree: t("Session tree"),
    delete: t("Delete session"),
  }
  const header = create("div", "", "sessions-heading")
  const heading = create("h1", t("Sessions"))
  const count = create("span", "", "sessions-count")
  count.setAttribute("role", "status")
  heading.append(count)
  const notice = create("p")
  notice.setAttribute("role", "status")
  header.append(heading, notice)

  const toolbar = create("search", "", "sessions-toolbar")
  const label = create("label", "", "sessions-search")
  const search = create("input")
  search.type = "search"
  search.id = label.htmlFor = "sessions-search"
  search.placeholder = t("Search title or domain")
  label.append(icon("search"), create("span", search.placeholder, "visually-hidden"), search)
  const filter = create("label")
  const status = create("select")
  status.ariaLabel = t("All statuses")
  for (const [value, text] of Object.entries({ "": t("All statuses"), ...states })) {
    const option = create("option", text)
    option.value = value
    status.append(option)
  }
  filter.append(icon("filter"), status)
  const group = button(t("Group by domain"))
  group.id = "group-by-domain"
  group.setAttribute("aria-pressed", "false")
  toolbar.append(label, filter, group)
  shell.prepend(header, toolbar)

  const table = create("table")
  table.id = "sessions-table"
  table.append(create("caption", t("Sessions"), "visually-hidden"))
  const columns = table.createTHead().insertRow()
  const updated = create("th")
  const sort = button(t("Last updated"))
  sort.append(icon("sort"))
  updated.append(sort)
  updated.setAttribute("aria-sort", "descending")
  columns.append(
    create("th", t("Session")),
    create("th", t("Status")),
    create("th", t("Created")),
    updated,
    create("th", t("Actions")),
  )
  for (const th of columns.cells) th.scope = "col"
  const empty = create("p", t("No matching sessions"), "sessions-empty")
  empty.hidden = true
  shell.append(table, empty)

  const collapsed = new Set<Domain>()
  let grouped = false
  let descending = true
  let rows: { session: SessionSummary; row: HTMLTableRowElement }[] = []

  function addGroup(body: HTMLTableSectionElement, domain: Domain, size: number): void {
    const th = create("th")
    th.scope = "rowgroup"
    th.colSpan = columns.cells.length
    const toggle = button("")
    toggle.append(
      icon("chevron"),
      domainLabel(domain),
      create("span", formatNumber(size), "sessions-count"),
    )
    function expand(open: boolean): void {
      toggle.setAttribute("aria-expanded", String(open))
      for (const row of body.rows) if (row.dataset.sessionId !== undefined) row.hidden = !open
    }
    toggle.addEventListener("click", () => {
      preview.dismiss()
      if (!collapsed.delete(domain)) collapsed.add(domain)
      expand(!collapsed.has(domain))
    })
    th.append(toggle)
    body.insertRow(0).append(th)
    expand(!collapsed.has(domain))
  }

  function render(): void {
    preview.dismiss()
    const query = search.value.trim().toLocaleLowerCase(locale)
    const matches = rows
      .filter(
        ({ session, row }) =>
          (!status.value || status.value === row.dataset.status) &&
          [sessionTitle(session), domainLabel(session.domain)].some((text) =>
            text.toLocaleLowerCase(locale).includes(query),
          ),
      )
      .sort(
        (a, b) =>
          (descending ? -1 : 1) * (a.session.updatedAt - b.session.updatedAt) ||
          a.session.id.localeCompare(b.session.id),
      )
    count.textContent = formatNumber(matches.length)
    empty.hidden = matches.length !== 0
    for (const body of [...table.tBodies]) body.remove()
    // First occurrence in timestamp order also orders the group headers.
    const groups = new Map<Domain, HTMLTableSectionElement>()
    for (const { session, row } of matches) {
      const key = grouped ? session.domain : undefined
      let body = groups.get(key)
      if (!body) {
        body = table.createTBody()
        groups.set(key, body)
      }
      row.hidden = false
      body.append(row)
    }
    if (grouped) for (const [domain, body] of groups) addGroup(body, domain, body.rows.length)
  }

  search.addEventListener("input", render)
  status.addEventListener("change", render)
  group.addEventListener("click", () => {
    grouped = !grouped
    group.setAttribute("aria-pressed", String(grouped))
    table.classList.toggle("grouped", grouped)
    render()
  })
  sort.addEventListener("click", () => {
    descending = !descending
    updated.setAttribute("aria-sort", descending ? "descending" : "ascending")
    render()
  })

  function dateCell(time: number, label: string): HTMLTableCellElement {
    const cell = create("td")
    cell.dataset.label = label
    const value = new Date(time)
    if (Number.isFinite(value.getTime())) {
      const stamp = create("time", dates.format(value))
      stamp.dateTime = value.toISOString()
      stamp.append(" ", create("span", times.format(value)))
      cell.append(stamp)
    }
    return cell
  }

  function rowFor(session: SessionSummary, state: keyof typeof states, disabled: boolean) {
    const row = create("tr")
    row.dataset.sessionId = session.id
    row.dataset.status = state
    const name = create("th")
    name.scope = "row"
    const title = button(sessionTitle(session), "sessions-title")
    const details = create("div", "", "sessions-name")
    details.append(icon("conversation"), title, create("bdi", domainLabel(session.domain)))
    name.append(details)
    preview.bind(row, title, session)
    const badge = create("td")
    badge.append(create("span", states[state], "sessions-state"))
    const controls = create("div", "", "sessions-actions")
    for (const action of Object.keys(actions) as Action[]) {
      const control = button("", action === "resume" ? "" : "icon-button")
      if (action === "resume") control.append(create("span", actions.resume))
      control.dataset.action = action
      control.ariaLabel = control.title = actions[action]
      control.disabled = disabled
      control.prepend(icon(action))
      control.addEventListener("click", (event) => {
        if (event.detail < 2) act(session, action)
      })
      controls.append(control)
    }
    row.append(
      name,
      badge,
      dateCell(session.createdAt, t("Created")),
      dateCell(session.updatedAt, t("Last updated")),
    )
    row.insertCell().append(controls)
    return row
  }

  function disableActions(): void {
    for (const { row } of rows) {
      for (const control of row.querySelectorAll<HTMLButtonElement>("[data-action]"))
        control.disabled = true
    }
  }

  function update(
    list: SessionSummary[],
    current: string | undefined,
    held: ReadonlySet<string>,
  ): void {
    const focused = document.activeElement
      ?.closest("#sessions-table tr[data-session-id]")
      ?.getAttribute("data-session-id")
    const action = document.activeElement?.getAttribute("data-action")
    rows = list.map((session) => {
      const state =
        session.id === current
          ? "current"
          : held.has(session.id)
            ? "in-use"
            : session.status === "idle"
              ? "saved"
              : "interrupted"
      return { session, row: rowFor(session, state, current === undefined || state === "in-use") }
    })
    render()
    if (focused) {
      const row = rows.find(
        ({ row }) => row.dataset.sessionId === focused && row.isConnected && !row.hidden,
      )?.row
      const target =
        row &&
        [...row.querySelectorAll("button")].find(
          (button) => button.dataset.action === (action ?? undefined) && !button.disabled,
        )
      const next = target ?? search
      next.focus({ preventScroll: true })
      preview.dismiss()
    }
  }

  function setNotice(text: string, readOnly = false): void {
    notice.textContent = text
    if (readOnly) notice.prepend(icon("lock"))
  }

  return { update, disableActions, setNotice }
}
