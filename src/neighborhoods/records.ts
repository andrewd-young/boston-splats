// Fetch each layer once and preserve compiler order regardless of arrival order.
export async function records<T extends Record<string, string[]>>(sources: T) {
  const data = {} as Record<keyof T, string>;
  await Promise.all(
    Object.entries(sources).map(async ([key, urls]) => {
      const parts = await Promise.all(
        urls.map(async (url) => {
          const response = await fetch(url);
          if (!response.ok) throw Error("Missing map layer " + url);
          return response.text();
        }),
      );
      data[key as keyof T] = parts.join("\n");
    }),
  );
  return data;
}
