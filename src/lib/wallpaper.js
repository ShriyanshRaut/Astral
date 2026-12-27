export const maxImageLength = 900000;

export async function decodeWallpaper(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

// Re-encode pixels only. Never upload the original file or its embedded metadata.
export async function compressWallpaper(url) {
  const image = await decodeWallpaper(url);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  for (const [size, quality] of [[2560,.88],[2048,.8],[1600,.75],[1280,.65],[960,.55]]) {
    const scale = Math.min(1, size / Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width = Math.max(1,Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1,Math.round(image.naturalHeight * scale));
    context.drawImage(image,0,0,canvas.width,canvas.height);
    let data = canvas.toDataURL("image/webp",quality);
    if (!data.startsWith("data:image/webp;")) data = canvas.toDataURL("image/jpeg",quality);
    if (data.length <= maxImageLength && data.startsWith("data:image/")) return data;
  }
  throw Error("Image too large");
}

export function wallpaperAccount(client, owner) {
  const table = () => client.from("account_wallpapers");
  async function read(columns, revision) {
    let query = table().select(columns).eq("user_id",owner);
    if (revision) query = query.eq("revision",revision);
    const {data,error} = await query.maybeSingle();
    if (error) throw error;
    return data;
  }
  return {
    async fetch(current) {
      const row = await read("revision");
      if (!row) return null;
      if (current?.revision === row.revision) return current;
      const full = await read("revision,image",row.revision);
      if (!full || full.image.length > maxImageLength ||
          !/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(full.image)) throw Error("Invalid wallpaper");
      return full;
    },
    async save(image, previous) {
      const revision = crypto.randomUUID();
      const change = previous
        ? table().update({image,revision}).eq("user_id",owner).eq("revision",previous)
        : table().insert({user_id:owner,image,revision});
      const {error} = await change.select("revision").single();
      if (error) throw error;
      return {revision,image};
    },
    async remove(revision) {
      const {error} = await table().delete().eq("user_id",owner).eq("revision",revision).select("revision").single();
      if (error) throw error;
    },
  };
}
