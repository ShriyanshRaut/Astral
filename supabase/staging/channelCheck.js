// One client in a dedicated test page. Never request mission rows or send events.
async function join(client, owner) {
  const channel = client.channel("astral:tasks:" + owner, { config: { private: true } });
  let timer;
  try {
    return await new Promise(resolve => {
      timer = setTimeout(() => resolve("unknown"), 15000);
      channel.on("broadcast", { event: "changed" }, () => {}).subscribe((status, error) => {
        if (status === "SUBSCRIBED") return resolve("joined");
        const reason = error?.cause?.reason ?? error?.message ?? "";
        if (status === "CHANNEL_ERROR" && /not authorized|unauthorized|forbidden|permission denied|do not have permissions? to read/i.test(reason)) {
          return resolve("denied");
        }
        resolve("unknown");
      });
    });
  } finally {
    clearTimeout(timer);
    await client.removeChannel(channel);
  }
}

export async function checkChannelAccess(client) {
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user) return "sign-in";
  const owner = data.user.id;
  const other = crypto.randomUUID();
  if (other === owner || await join(client, owner) !== "joined") return "unknown";
  const result = await join(client, other);
  if (result === "joined") return "failed";
  if (result !== "denied") return "unknown";
  const end = await client.auth.getUser();
  return !end.error && end.data?.user?.id === owner ? "passed" : "unknown";
}
