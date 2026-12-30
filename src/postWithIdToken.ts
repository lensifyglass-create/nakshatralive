type TokenUser = { getIdToken: (forceRefresh?: boolean) => Promise<string> };

/** POSTs with a Firebase ID token; on AUTH_REQUIRED, force-refreshes it and retries once. */
export async function postWithIdToken(user: TokenUser, url: string, body: unknown): Promise<Response> {
  const send = async (forceRefresh: boolean) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await user.getIdToken(forceRefresh)}`,
      },
      body: JSON.stringify(body),
    });

  const response = await send(false);
  if (response.status !== 401) return response;
  const data = (await response.clone().json().catch(() => null)) as { errorCode?: string } | null;
  return data?.errorCode === 'AUTH_REQUIRED' ? send(true) : response;
}
