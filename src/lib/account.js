const labels = new Map([["google", "Google"], ["github", "GitHub"]]);

export function linkedProviders(user) {
  const providers = new Set([
    ...(user.identities ?? []).map(identity => identity.provider),
    ...(user.app_metadata?.providers ?? []),
    user.app_metadata?.provider,
  ]);
  return [...labels].filter(([key]) => providers.has(key)).map(([, label]) => label);
}
