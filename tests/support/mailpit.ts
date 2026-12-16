const MAILPIT_URL = 'http://localhost:8025';

/** The newest sign-in link sent to `email`; with `subject`, only from that email. */
export async function readMagicLink(email: string, subject?: string) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const query = subject
      ? `to:"${email}" subject:"${subject}"`
      : `to:"${email}"`;
    const search = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(query)}`
    ).then((response) => response.json());
    // Newest first; invitation emails to the same address carry no sign-in link.
    for (const { ID } of search.messages ?? []) {
      const message = await fetch(`${MAILPIT_URL}/api/v1/message/${ID}`).then(
        (response) => response.json()
      );
      const link = message.HTML.match(
        /href="([^"]*\/api\/auth\/magic-link\/verify[^"]*)"/
      )?.[1];
      if (link) return link.replaceAll('&amp;', '&');
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No magic-link email reached ${email} within 15s`);
}

export async function countEmails(email: string) {
  const search = await fetch(
    `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`
  ).then((response) => response.json());
  return search.messages_count as number;
}
