/**
 * Opens a short-lived file link in a new tab. The tab opens before the request
 * so the browser treats it as part of the click, not a blocked popup.
 */
export async function openSignedLink(
  fetchLink: () => Promise<{ url: string }>
) {
  const tab = window.open('', '_blank');
  try {
    const { url } = await fetchLink();
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.location.href = url;
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
}
