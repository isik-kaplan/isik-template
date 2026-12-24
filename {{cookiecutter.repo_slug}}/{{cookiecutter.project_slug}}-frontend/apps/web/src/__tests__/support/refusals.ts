/** What the page reads out, each with the ids of the fields marked invalid and described by it. */
export function refusals(): [string, string[]][] {
  return [...document.querySelectorAll('[role="alert"]')].map((alert) => [
    alert.textContent ?? '',
    [...document.querySelectorAll('[aria-invalid="true"]')]
      .filter((field) => alert.id && (field.getAttribute('aria-describedby') ?? '').split(' ').includes(alert.id))
      .map((field) => field.id),
  ])
}
