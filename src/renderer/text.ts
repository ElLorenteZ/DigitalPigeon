// Text helpers shared by the request form and the response views.
export const errorText = (error: unknown) =>
  String((error as Error)?.message ?? error);

export const sizeText = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KiB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
